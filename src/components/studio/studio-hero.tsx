import { getPublicAlbumCampaign, matchesPublicAlbumDraft, publicAlbumOrderHref } from '@/lib/studio/public-album-route';
import { StudioTour } from './studio-tour';
import { StudioGallery } from './studio-gallery';
import { scopeStudioAlbums, STUDIO_MARKETING_IMAGES, type StudioSurfaceScope } from '@/lib/studio/studio-surface';
import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { motion } from 'framer-motion';
import {
  ArrowDown,
  ArrowRight,
  Baby,
  Camera,
  Check,
  LayoutGrid,
  Loader2,
  Package,
  PawPrint,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  User,
  Users,
} from 'lucide-react';
import {
  BUILTIN_STUDIO_ALBUMS,
  NATAL_ALBUM_ID,
  PET_ALBUM_ID,
  type AlbumSubjectType,
  type StudioAlbum,
} from '@/lib/studio/albums-catalog';
import { sharePublicCatalogRequest } from '@/lib/studio/public-catalog-request';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import {
  createCompactPreviewDataUrl,
  loadOnboardingSession,
  saveStudioAlbumDraft,
} from '@/lib/onboarding/unified-session';
import {
  hasCompleteAlbumSelection,
  loadSharedAlbumSelection,
  MAX_SELECTED_ALBUM_SCENES,
  saveSharedAlbumSelection,
  subscribeSharedAlbumSelection,
  type SelectedAlbumSceneRef,
} from '@/lib/studio/album-selection-store';
import {
  emitGuidedAlbumSelection,
  GUIDED_ALBUM_SELECT_EVENT,
  type GuidedAlbumSelectionDetail,
  getAlbumConfirmationMessage,
  GuidedStepper,
  type GuidedJourneyStepId,
} from '@/components/studio/guided-stepper';
import { SINGLE_ALBUM_OFFER } from '@/lib/billing/pricing-catalog';
import { ClayScrollTrack } from '@/components/landing/clay-motion';
import { useI18n } from '@/lib/i18n/provider';
import {
  areStudioCategoriesCompatible,
  type PhotoValidationResult,
} from '@/lib/studio/photo-validation';
import { validateStudioPhoto } from '@/lib/studio/photo-validation.functions';

const LazyQuickAccountModal = lazy(() =>
  import('@/components/auth/quick-account-modal').then((m) => ({
    default: m.QuickAccountModal,
  })),
);

const CHRISTMAS_GALLERY_RIBBON = [
  { src: '/images/christmas/natal-produto-globo-cristal-neve.jpg', label: 'Produto · Editorial' },
  { src: '/images/pets/pet-bengalas-neve-cachorro.jpg', label: 'Pet · Estúdio' },
  { src: '/images/christmas/natal-mulher-bola-gigante-casaco.jpg', label: 'Retrato Feminino' },
  { src: '/images/christmas/natal-produto-bengala-serum.jpg', label: 'Cosméticos HD' },
  { src: '/images/gallery/Embalagem_Funko_Casal_Natalino.webp', label: 'Criativo Colecionável' },
  { src: '/images/christmas/natal-homem-boneco-neve-alpes.jpg', label: 'Retrato Masculino' },
];

export type ExpressSubjectId = 'pet' | 'bebe' | 'homem' | 'mulher' | 'produto' | 'familia' | string;

interface ExpressOption {
  id: ExpressSubjectId;
  subjectType: AlbumSubjectType;
  label: string;
  subtitle: string;
  uploadHint: string;
  thumb: string;
  albumId: string;
  icon: typeof PawPrint;
}

const DEFAULT_EXPRESS_OPTIONS: ExpressOption[] = [
  {
    id: 'pet',
    subjectType: 'pet',
    label: 'Pet',
    subtitle: 'Gato ou cachorro',
    uploadHint: 'Foto nítida do rostinho do seu pet bem iluminado e de frente.',
    thumb: '/images/pets/pet-bengalas-neve-cachorro.jpg',
    albumId: PET_ALBUM_ID,
    icon: PawPrint,
  },
  {
    id: 'bebe',
    subjectType: 'bebe',
    label: 'Bebê',
    subtitle: 'Menino ou menina',
    uploadHint: 'Foto clara e de frente do rostinho do bebê, sem filtros pesados.',
    thumb: '/images/christmas/natal-bebe-negro-meu-primeiro-natal.jpg',
    albumId: 'album-natal-bebe',
    icon: Baby,
  },
  {
    id: 'homem',
    subjectType: 'homem',
    label: 'Homem',
    subtitle: 'Ensaio masculino',
    uploadHint: 'Selfie ou retrato nítido de frente com boa iluminação no rosto.',
    thumb: '/images/christmas/natal-homem-boneco-neve-alpes.jpg',
    albumId: 'album-natal-homem',
    icon: User,
  },
  {
    id: 'mulher',
    subjectType: 'mulher',
    label: 'Mulher',
    subtitle: 'Ensaio feminino',
    uploadHint: 'Selfie ou retrato nítido de frente com boa luz e rosto visível.',
    thumb: '/images/christmas/natal-mulher-bola-gigante-casaco.jpg',
    albumId: 'album-natal-mulher',
    icon: User,
  },
  {
    id: 'produto',
    subjectType: 'produto',
    label: 'Seu Produto',
    subtitle: 'Foto comercial HD',
    uploadHint: 'Foto nítida do produto com o rótulo legível e boa iluminação.',
    thumb: '/images/christmas/natal-produto-bengala-serum.jpg',
    albumId: NATAL_ALBUM_ID,
    icon: Package,
  },
];

function iconForSubject(subjectType: AlbumSubjectType): typeof PawPrint {
  if (subjectType === 'pet') return PawPrint;
  if (subjectType === 'bebe') return Baby;
  if (subjectType === 'produto') return Package;
  if (subjectType === 'familia') return Users;
  return User;
}

function uploadHintForSubject(subjectType: AlbumSubjectType): string {
  if (subjectType === 'pet') return 'Foto nítida do rostinho do seu pet bem iluminado e de frente.';
  if (subjectType === 'bebe') return 'Foto clara e de frente do rostinho do bebê, sem filtros pesados.';
  if (subjectType === 'produto') return 'Foto nítida do produto com o rótulo legível e boa iluminação.';
  if (subjectType === 'familia') return 'Foto nítida do casal ou família de frente, com os rostos bem iluminados.';
  return 'Selfie ou retrato nítido de frente com boa iluminação no rosto.';
}

export const EXPRESS_UPLOAD_STORAGE_KEY = 'clauthor_express_upload_v1';

export function StudioHero({ scope = 'general', albumSlug }: { scope?: StudioSurfaceScope; albumSlug?: string }) {
  const { locale } = useI18n();
  const fetchPublished = useServerFn(getPublishedStudioAlbums);
  const [catalogStatus, setCatalogStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const runPhotoValidation = useServerFn(validateStudioPhoto);
  // Deep links wait for the published catalog instead of showing unrelated built-in albums.
  const [publishedAlbums, setPublishedAlbums] = useState<StudioAlbum[]>(() => albumSlug ? [] : scopeStudioAlbums(BUILTIN_STUDIO_ALBUMS.filter(a => a.showInEstudio), scope));
  const ribbon = albumSlug ? publishedAlbums.flatMap(album => album.scenes).slice(0, 12).map(scene => ({ src: scene.src, label: scene.title })) : scope === 'christmas' ? CHRISTMAS_GALLERY_RIBBON : STUDIO_MARKETING_IMAGES;
  const readInitialDraft = () => {
    const draft = loadOnboardingSession().albumDraft;
    // Don't attach a photo from another album to an explicit public link.
    if (albumSlug && !matchesPublicAlbumDraft(draft, albumSlug)) return undefined;
    return draft;
  };
  const [selectedId, setSelectedId] = useState<ExpressSubjectId | null>(() => {
    const draft = readInitialDraft();
    return draft?.albumId || draft?.typeId || null;
  });
  const [photoDataUrl, setPhotoDataUrl] = useState<string>(
    () => readInitialDraft()?.uploadedImageDataUrl || '',
  );
  const [photoCategory, setPhotoCategory] = useState<AlbumSubjectType | null>(() => {
    const t = readInitialDraft()?.typeId;
    return t === 'pet' || t === 'bebe' || t === 'homem' || t === 'mulher' || t === 'produto' || t === 'familia'
      ? t
      : null;
  });
  const [photoAlbumId, setPhotoAlbumId] = useState<string | undefined>(() => readInitialDraft()?.albumId);
  const [photoMime, setPhotoMime] = useState<string>('image/jpeg');
  const [photoName, setPhotoName] = useState<string>(
    () => readInitialDraft()?.uploadedImageName || '',
  );
  const [photoValidation, setPhotoValidation] = useState<PhotoValidationResult | null>(null);
  const [validatingPhoto, setValidatingPhoto] = useState(false);
  const [photoValidationConfirmed, setPhotoValidationConfirmed] = useState(false);
  const [storedPicks, setPickedScenes] = useState<SelectedAlbumSceneRef[]>(
    () => loadSharedAlbumSelection().selectedScenes,
  );
  const pickedScenes = storedPicks.filter(pick => publishedAlbums.some(album => album.id === pick.albumId && album.scenes.some(scene => scene.id === pick.id)));
  const [autoSelectNotice, setAutoSelectNotice] = useState<string>('');
  const [uploadError, setUploadError] = useState<string>('');
  const [preparing, setPreparing] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const uploadStepRef = useRef<HTMLDivElement | null>(null);
  const generateStepRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const sync = () => setPickedScenes(loadSharedAlbumSelection().selectedScenes);
    sync();
    return subscribeSharedAlbumSelection((state) => setPickedScenes(state.selectedScenes));
  }, []);

  const offerPrice = SINGLE_ALBUM_OFFER.priceBrl;
  const offerPerPhoto = (SINGLE_ALBUM_OFFER.priceBrl / SINGLE_ALBUM_OFFER.postsCount)
    .toFixed(2)
    .replace('.', ',');

  const campaign = albumSlug ? getPublicAlbumCampaign(albumSlug) : undefined;
  const publicCampaign = Boolean(albumSlug);
  const individualAlbum = publicCampaign && !campaign ? publishedAlbums[0] : undefined;
  const petCampaign = (campaign?.subject === 'pet' && !campaign.species) || individualAlbum?.subjectType === 'pet';
  const campaignExamples = publishedAlbums.flatMap(a => a.scenes);
  const campaignReady = publishedAlbums.some(a => a.scenes.length >= MAX_SELECTED_ALBUM_SCENES);
  const speciesExamples = petCampaign ? (['dog', 'cat'] as const).flatMap(species => { const scene = campaignExamples.find(s => s.referenceSpecies === species); return scene ? [{ ...scene, label: species === 'dog' ? 'Cachorros' : 'Gatos' }] : []; }) : [];
  const heroExamples = speciesExamples.length === 2 ? speciesExamples : campaignExamples.slice(0, 2).map((scene, index) => ({ ...scene, label: `Cenário ${index + 1}` }));
  const copy =
    locale === 'en'
      ? {
          eyebrow: `Zero prompts · 1 phone photo → ${SINGLE_ALBUM_OFFER.postsCount} ready posts`,
          title: `Zero prompts. 1 photo becomes ${SINGLE_ALBUM_OFFER.postsCount} posts ready to sell`,
          subtitlePre: 'Forget complex AI commands and hours of editing. Upload 1 photo of your product, portrait, couple, baby, or pet — try your ',
          subtitleStrong1: '1st real preview free',
          subtitleMid: ` in seconds and unlock all ${SINGLE_ALBUM_OFFER.postsCount} posts for `,
          subtitleStrong2: `R$ ${offerPrice} one-time`,
          subtitleEnd: ' — no subscription.',
          calloutEyebrow: 'Zero prompts · Ready result',
          calloutTitle: `Create ${SINGLE_ALBUM_OFFER.postsCount} ready-to-post images in one click.`,
          calloutDesc: 'No prompts, no designer, no waiting. Pick your album below, upload 1 phone photo, and post today.',
          calloutCta: 'Browse ready albums',
          step1Title: 'Choose what you want to transform',
          step2Title: 'Upload 1 clear photo',
          uploadPreparing: 'Preparing your photo…',
          uploadCta: 'Tap here to upload your photo',
          uploadHint: 'Phone or desktop · good lighting ensures maximum studio fidelity',
          photoReady: 'Photo ready',
          previewLabel: '1st real preview free',
          unlockNotePre: 'Then unlock all ',
          unlockNoteStrong: `${SINGLE_ALBUM_OFFER.postsCount} studio posts for R$ ${offerPrice} via Pix or up to 5x by card`,
          unlockNoteEnd: ' (no subscription)',
          changePhoto: 'Change image',
          generateCta: 'See 1st free preview',
          trustMain: `Zero prompts · 1st preview free · R$ ${offerPrice} via Pix or up to 5x by card`,
          trustNoSub: 'No subscription',
          trustFidelity: 'True product & portrait fidelity',
          exploreScenes: 'Explore 24+ ready scenes ↓',
        }
      : locale === 'es'
        ? {
            eyebrow: `Sin prompts · 1 foto del móvil → ${SINGLE_ALBUM_OFFER.postsCount} publicaciones listas`,
            title: `Sin prompts. 1 foto se convierte en ${SINGLE_ALBUM_OFFER.postsCount} publicaciones listas`,
            subtitlePre: 'Olvídate de comandos complicados y horas editando. Sube 1 foto de tu producto, retrato, pareja, bebé o mascota — prueba tu ',
            subtitleStrong1: '1ª vista previa gratis',
            subtitleMid: ` en segundos y desbloquea las ${SINGLE_ALBUM_OFFER.postsCount} publicaciones por `,
            subtitleStrong2: `R$ ${offerPrice} pago único`,
            subtitleEnd: ' — sin suscripción.',
            calloutEyebrow: 'Sin prompts · Resultado listo',
            calloutTitle: `Con un solo clic, creas ${SINGLE_ALBUM_OFFER.postsCount} publicaciones.`,
            calloutDesc: 'Sin prompts, sin diseñador, sin espera. Elige el álbum abajo, sube 1 foto y publica hoy mismo.',
            calloutCta: 'Ver álbumes listos',
            step1Title: 'Elige qué quieres transformar',
            step2Title: 'Sube 1 foto nítida',
            uploadPreparing: 'Preparando tu foto…',
            uploadCta: 'Toca aquí para subir tu foto',
            uploadHint: 'Móvil o ordenador · buena luz garantiza máxima fidelidad de estudio',
            photoReady: 'Foto lista',
            previewLabel: '1ª vista previa gratis',
            unlockNotePre: 'Luego desbloquea las ',
            unlockNoteStrong: `${SINGLE_ALBUM_OFFER.postsCount} publicaciones de estudio por R$ ${offerPrice} vía Pix o hasta 5x con tarjeta`,
            unlockNoteEnd: ' (sin suscripción)',
            changePhoto: 'Cambiar imagen',
            generateCta: 'Ver 1ª vista previa gratis',
            trustMain: `Sin prompts · 1ª vista previa gratis · R$ ${offerPrice} en Pix o hasta 5x`,
            trustNoSub: 'Sin suscripción',
            trustFidelity: 'Fidelidad real a tu producto y rostro',
            exploreScenes: 'Explorar 24+ escenas listas ↓',
          }
        : {
            eyebrow: `Sem prompt · 1 foto do celular → ${SINGLE_ALBUM_OFFER.postsCount} postagens prontas`,
            title: `Sem prompt. 1 foto vira ${SINGLE_ALBUM_OFFER.postsCount} postagens prontas para vender`,
            subtitlePre: 'Esqueça comandos complicados e horas editando. Envie 1 foto do seu produto, retrato, casal, bebê ou pet — teste sua ',
            subtitleStrong1: '1ª prévia grátis',
            subtitleMid: ' em segundos e libere o álbum completo por ',
            subtitleStrong2: `R$ ${offerPrice} no Pix ou até 5x no cartão`,
            subtitleEnd: ' — sem mensalidade.',
            calloutEyebrow: 'Sem prompt · Resultado na hora',
            calloutTitle: `Com apenas um clique, você cria ${SINGLE_ALBUM_OFFER.postsCount} postagens.`,
            calloutDesc: 'Sem prompt, sem designer, sem espera. Escolha o álbum abaixo, envie 1 foto e saia com sua campanha pronta para Instagram, WhatsApp e anúncios.',
            calloutCta: 'Escolher fotos do álbum',
            step1Title: 'Escolha o que você quer transformar',
            step2Title: 'Envie 1 foto nítida',
            uploadPreparing: 'Preparando sua foto…',
            uploadCta: 'Toque aqui para enviar sua foto',
            uploadHint: 'Celular ou computador · boa iluminação garante máxima fidelidade',
            photoReady: 'Foto pronta',
            previewLabel: '1ª prévia real grátis',
            unlockNotePre: 'Depois libere todas as ',
            unlockNoteStrong: `${SINGLE_ALBUM_OFFER.postsCount} postagens de estúdio por R$ ${offerPrice} no Pix ou em até 5x no cartão`,
            unlockNoteEnd: ` (R$ ${offerPerPhoto}/foto à vista · sem mensalidade)`,
            changePhoto: 'Trocar imagem',
            generateCta: 'Ver 1ª prévia grátis',
            trustMain: `Sem prompt · 1ª prévia grátis · R$ ${offerPrice} no Pix ou até 5x no cartão`,
            trustNoSub: 'Sem mensalidade',
            trustFidelity: 'Fidelidade real ao seu produto',
            exploreScenes: 'Explorar 24+ cenários prontos ↓',
          };

  useEffect(() => {
    let active = true;
    setCatalogStatus('loading');
    void sharePublicCatalogRequest(JSON.stringify([scope, albumSlug]), () => fetchPublished({ data: { surface: 'estudio', scope, albumSlug } }))
      .then((res) => {
        if (active) setCatalogStatus(res.ok ? 'ready' : 'error');
        if (active && res.ok) {
          setPublishedAlbums(res.albums);
        }
      })
      .catch(() => {
        if (active) setCatalogStatus('error');
      });
    return () => {
      active = false;
    };
  }, [fetchPublished, scope, albumSlug]);

  const expressOptions = useMemo<ExpressOption[]>(() => {
    const localizedDefaults = DEFAULT_EXPRESS_OPTIONS.map((opt) => {
      if (locale === 'en') {
        const map: Record<string, { label: string; subtitle: string }> = {
          pet: { label: 'Pet', subtitle: 'Cat or dog' },
          bebe: { label: 'Baby', subtitle: 'Boy or girl' },
          homem: { label: 'Men', subtitle: 'Male portrait' },
          mulher: { label: 'Women', subtitle: 'Female portrait' },
          produto: { label: 'Your Product', subtitle: 'Commercial HD photo' },
        };
        const tr = map[opt.id];
        return tr ? { ...opt, label: tr.label, subtitle: tr.subtitle } : opt;
      }
      if (locale === 'es') {
        const map: Record<string, { label: string; subtitle: string }> = {
          pet: { label: 'Mascota', subtitle: 'Perro o gato' },
          bebe: { label: 'Bebé', subtitle: 'Niño o niña' },
          homem: { label: 'Hombre', subtitle: 'Retrato masculino' },
          mulher: { label: 'Mujer', subtitle: 'Retrato femenino' },
          produto: { label: 'Tu Producto', subtitle: 'Foto comercial HD' },
        };
        const tr = map[opt.id];
        return tr ? { ...opt, label: tr.label, subtitle: tr.subtitle } : opt;
      }
      return opt;
    });

    if (albumSlug || scope === 'general') return publishedAlbums.map((album) => ({
      id: album.id, subjectType: album.subjectType, label: album.title,
      subtitle: album.subtitle?.slice(0, 60) || `${album.scenes.length} cenários`,
      uploadHint: uploadHintForSubject(album.subjectType), thumb: album.coverSrc || album.scenes[0].src,
      albumId: album.id, icon: iconForSubject(album.subjectType),
    }));
    const byId = new Map(publishedAlbums.map((a) => [a.id, a]));

    const baseOptions = localizedDefaults.map((opt) => {
      const matched = byId.get(opt.albumId);
      if (!matched) return null;
      const customCover = matched.scenes.find((s) => s.isBuiltIn === false || Boolean(s.storagePath))?.src;
      return {
        ...opt,
        thumb: customCover || opt.thumb,
      };
    }).filter((opt): opt is ExpressOption => opt !== null);

    const baseAlbumIds = new Set(DEFAULT_EXPRESS_OPTIONS.map((o) => o.albumId));
    const customAlbums = publishedAlbums.filter(
      (a) => !a.isBuiltIn && !baseAlbumIds.has(a.id) && a.scenes.length > 0,
    );

    const customOptions: ExpressOption[] = customAlbums.map((album) => ({
      id: album.id,
      subjectType: album.subjectType,
      label: album.title,
      subtitle:
        album.subtitle && album.subtitle.length <= 36
          ? album.subtitle
          : `${album.scenes.length} ${album.scenes.length === 1 ? 'cenário' : 'cenários'}`,
      uploadHint: uploadHintForSubject(album.subjectType),
      thumb: album.coverSrc || album.scenes[0].src,
      albumId: album.id,
      icon: iconForSubject(album.subjectType),
    }));

    return [...baseOptions, ...customOptions];
  }, [publishedAlbums, locale, scope, albumSlug]);

  const activeOption = (albumSlug && pickedScenes.length ? expressOptions.find(o => o.albumId === pickedScenes[0].albumId) : undefined) ?? expressOptions.find((o) => o.id === selectedId || o.albumId === selectedId) ?? (albumSlug && expressOptions.length === 1 ? expressOptions[0] : null);
  useEffect(() => {
    if (!albumSlug) return;
    const syncAlbumFromGallery = (event: Event) => {
      const detail = (event as CustomEvent<GuidedAlbumSelectionDetail>).detail;
      const option = expressOptions.find(item => item.albumId === detail?.albumId);
      if (option) setSelectedId(option.id);
    };
    window.addEventListener(GUIDED_ALBUM_SELECT_EVENT, syncAlbumFromGallery);
    return () => window.removeEventListener(GUIDED_ALBUM_SELECT_EVENT, syncAlbumFromGallery);
  }, [albumSlug, expressOptions]);
  const hasCompleteOffer = !publicCampaign || (publishedAlbums.find(a => a.id === activeOption?.albumId)?.scenes.length ?? 0) >= MAX_SELECTED_ALBUM_SCENES;
  const selectionComplete = publicCampaign
    ? hasCompleteAlbumSelection(pickedScenes, activeOption?.albumId)
    : pickedScenes.length > 0;
  const canUploadPhoto = !publicCampaign || (hasCompleteOffer && selectionComplete);

  // Keep the photo when editing this album, but never show another album's photo.
  useEffect(() => {
    if (!publicCampaign || !activeOption || !photoDataUrl || photoAlbumId === activeOption.albumId) return;
    setPhotoDataUrl('');
    setPhotoName('');
    setPhotoCategory(null);
    setPhotoValidation(null);
    setPhotoValidationConfirmed(false);
    setPhotoAlbumId(undefined);
  }, [publicCampaign, activeOption?.albumId, photoDataUrl, photoAlbumId]);

  const handleSelectOption = (opt: ExpressOption) => {
    const keepPhoto =
      Boolean(photoDataUrl) && areStudioCategoriesCompatible(photoCategory, opt.subjectType);
    setSelectedId(opt.id);
    setUploadError('');
    setAutoSelectNotice('');
    setPhotoValidation(null);
    setPhotoValidationConfirmed(false);

    if (storedPicks.some(scene => scene.albumId !== opt.albumId)) {
      saveSharedAlbumSelection({ albumId: opt.albumId, selectedSceneIds: [], selectedScenes: [] });
      setPickedScenes([]);
    }
    if (!keepPhoto && photoDataUrl) {
      setPhotoDataUrl('');
      setPhotoName('');
      setPhotoCategory(null);
      saveSharedAlbumSelection({
        albumId: opt.albumId,
        selectedSceneIds: [],
        selectedScenes: [],
      });
      setPickedScenes([]);
    }

    emitGuidedAlbumSelection({
      albumId: opt.albumId,
      subjectType: opt.subjectType,
      label: opt.label,
    });
    saveStudioAlbumDraft({
      albumId: opt.albumId,
      publicAlbumSlug: albumSlug,
      stage: 'config',
      typeId: opt.subjectType,
      typeTitle: opt.label,
      imageCount: keepPhoto ? pickedScenes.length || 15 : 15,
      uploadedImageDataUrl: keepPhoto ? photoDataUrl : undefined,
      uploadedImageName: keepPhoto ? photoName : undefined,
    });
    window.setTimeout(() => {
      uploadStepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 90);
  };

  const persistPhotoDraft = (dataUrl: string, mime: string, name: string, opt: ExpressOption | null) => {
    if (!opt || !dataUrl) return;
    try {
      window.sessionStorage.setItem(
        EXPRESS_UPLOAD_STORAGE_KEY,
        JSON.stringify({
          dataUrl,
          mime,
          fileName: name,
          subject: opt.subjectType,
          albumId: opt.albumId,
          autoGenerate: !publicCampaign,
          publicAlbumSlug: albumSlug,
          createdAt: Date.now(),
        }),
      );
    } catch {
      // sessionStorage quota fallback handled by unified session below
    }

    saveStudioAlbumDraft({
      albumId: opt.albumId,
      publicAlbumSlug: albumSlug,
      stage: 'config',
      typeId: opt.subjectType,
      typeTitle: opt.label,
      imageCount: pickedScenes.length || 15,
      uploadedImageDataUrl: dataUrl,
      uploadedImageName: name,
    });
  };

  const handleAutoSelect15FromHero = () => {
    if (!activeOption) return;
    const catalog = publishedAlbums;
    const matchedAlbum =
      catalog.find((a) => a.id === activeOption.albumId) ??
      catalog.find((a) => a.subjectType === activeOption.subjectType) ??
      null;
    const rawPool = matchedAlbum
      ? matchedAlbum.scenes.map((s) => ({ ...s, albumId: matchedAlbum.id }))
      : catalog.flatMap((a) =>
          a.scenes
            .filter((s) => s.subjectType === activeOption.subjectType)
            .map((s) => ({ ...s, albumId: a.id })),
        );

    const unique: SelectedAlbumSceneRef[] = [];
    const seen = new Set<string>();
    for (const s of rawPool) {
      const key = s.id || s.storagePath || s.src;
      if (!key || seen.has(key)) continue;
      seen.add(key);
      unique.push({
        id: s.id,
        albumId: s.albumId,
        title: s.title,
        src: s.src,
        storagePath: s.storagePath,
        subjectType: s.subjectType,
      });
      if (unique.length >= MAX_SELECTED_ALBUM_SCENES) break;
    }

    if (unique.length === 0) {
      setAutoSelectNotice('Nenhuma imagem disponível neste álbum no momento.');
      return;
    }

    const next = saveSharedAlbumSelection({
      albumId: activeOption.albumId,
      selectedSceneIds: unique.map((u) => u.id),
      selectedScenes: unique,
    });
    setPickedScenes(next.selectedScenes);
    setAutoSelectNotice(
      unique.length < MAX_SELECTED_ALBUM_SCENES
        ? `Selecionamos todas as ${unique.length} imagens disponíveis neste álbum. Você pode editar ou remover qualquer uma na galeria.`
        : 'Pronto! 15 imagens selecionadas automaticamente. Confira o resumo abaixo ou edite na galeria se quiser.',
    );
  };

  const handleFileChange = async (file: File | null | undefined) => {
    if (!file || !canUploadPhoto) return;
    setUploadError('');
    if (!file.type.startsWith('image/')) {
      setUploadError('Envie um arquivo de imagem (JPG, PNG ou WebP).');
      return;
    }
    if (file.size > 15 * 1024 * 1024) {
      setUploadError('A imagem deve ter no máximo 15 MB.');
      return;
    }

    setPreparing(true);
    try {
      // Validate real minimum image resolution so tiny/blurry images are caught honestly
      const dimensions = await new Promise<{ w: number; h: number }>((resolve, reject) => {
        const objectUrl = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => {
          URL.revokeObjectURL(objectUrl);
          resolve({ w: img.naturalWidth, h: img.naturalHeight });
        };
        img.onerror = () => {
          URL.revokeObjectURL(objectUrl);
          reject(new Error('invalid_image'));
        };
        img.src = objectUrl;
      });

      if (dimensions.w < 200 || dimensions.h < 200) {
        setUploadError(
          `Esta imagem é muito pequena (${dimensions.w}×${dimensions.h}px). Envie uma foto mais nítida (mínimo 200×200px) para o rosto/produto ficar perfeito.`,
        );
        return;
      }

      const compactUrl = await createCompactPreviewDataUrl(file, 960);
      if (!compactUrl) {
        setUploadError('Não foi possível ler essa imagem. Tente outra foto da galeria.');
        return;
      }
      const mimeMatch = /^data:([^;]+);base64,/.exec(compactUrl);
      const resolvedMime = mimeMatch?.[1] || file.type || 'image/jpeg';
      const resolvedName = file.name || 'foto-cliente.jpg';
      setPhotoDataUrl(compactUrl);
      setPhotoAlbumId(activeOption?.albumId);
      setPhotoMime(resolvedMime);
      setPhotoName(resolvedName);
      setPhotoCategory(activeOption?.subjectType ?? null);
      setPhotoValidation(null);
      setPhotoValidationConfirmed(false);
      // Persist immediately BEFORE login so photo is never lost or asked twice
      persistPhotoDraft(compactUrl, resolvedMime, resolvedName, activeOption);

      if (activeOption) {
        setValidatingPhoto(true);
        void runPhotoValidation({
          data: {
            imageDataUrl: compactUrl,
            targetCategory: activeOption.subjectType,
          },
        })
          .then((res) => {
            setPhotoValidation(res);
          })
          .catch(() => {
            setPhotoValidation(null);
          })
          .finally(() => {
            setValidatingPhoto(false);
          });
      }

      window.setTimeout(() => {
        generateStepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
    } catch {
      setUploadError('Não foi possível ler essa imagem. Tente outra foto da galeria.');
    } finally {
      setPreparing(false);
    }
  };

  const isPhotoBlocked = photoValidation?.status === 'blocked';
  const needsPhotoConfirmation =
    photoValidation?.status === 'needs_confirmation' && !photoValidationConfirmed;

  const persistExpressDraftAndRedirect = () => {
    if (!activeOption || !photoDataUrl) return;
    if (publicCampaign && (!selectionComplete || photoAlbumId !== activeOption.albumId || !hasCompleteAlbumSelection(loadSharedAlbumSelection().selectedScenes, activeOption.albumId))) {
      setUploadError('Selecione exatamente 15 referências deste álbum antes de continuar.');
      return;
    }
    persistPhotoDraft(photoDataUrl, photoMime, photoName || 'foto-cliente.jpg', activeOption);
    const targetUrl = `/space?view=studio&album=${encodeURIComponent(activeOption.albumId)}&subject=${encodeURIComponent(activeOption.subjectType)}&autogen=1${scope === 'christmas' ? '&colecao=natal' : ''}`;
    window.location.assign(albumSlug ? publicAlbumOrderHref(albumSlug, activeOption.albumId) : targetUrl);
  };

  const handleGenerateClick = async () => {
    if (!activeOption || !photoDataUrl) return;
    if (!hasCompleteOffer) { setUploadError('Este álbum ainda não tem 15 cenários publicados. Nenhum pagamento será solicitado.'); return; }
    if (publicCampaign && (!selectionComplete || photoAlbumId !== activeOption.albumId || !hasCompleteAlbumSelection(loadSharedAlbumSelection().selectedScenes, activeOption.albumId))) {
      setUploadError('Selecione exatamente 15 referências deste álbum antes de continuar.');
      return;
    }
    if (isPhotoBlocked) {
      setUploadError(photoValidation?.message || 'Envie uma foto compatível com o álbum escolhido.');
      return;
    }
    if (needsPhotoConfirmation) {
      setUploadError('Confirme se a foto combina com o álbum ou envie outra imagem antes de gerar.');
      return;
    }
    // Always persist the full order (album + photo + selected scenes) BEFORE checking/opening login
    persistPhotoDraft(photoDataUrl, photoMime, photoName || 'foto-cliente.jpg', activeOption);
    setPreparing(true);
    try {
      const { supabase } = await import('@/lib/supabase');
      const { data } = await supabase.auth.getSession();
      if (data.session?.user) {
        persistExpressDraftAndRedirect();
        return;
      }
      setShowAuthModal(true);
    } catch {
      setShowAuthModal(true);
    } finally {
      setPreparing(false);
    }
  };

  return (
    <section
      id="topo"
      className={`relative overflow-x-clip bg-[#07070A] text-[#F5F5F7] ${publicCampaign ? "pt-24 pb-8" : "pt-28 pb-20 sm:pt-32 lg:pb-24"}`}
    >
      {!publicCampaign && <StudioTour />}
      {!publicCampaign && activeOption && pickedScenes.length === 0 && (() => {
        const next = !photoDataUrl
          ? { href: '#galeria', step: '2', label: 'Escolha as imagens do álbum' }
          : { href: '#etapa-sua-foto', step: '4', label: 'Gere o seu álbum' };
        return (
          <div className="fixed bottom-5 left-1/2 z-40 -translate-x-1/2">
          <a
            href={next.href}
            data-testid="guided-next-step"
            className="guide-led inline-flex items-center gap-2.5 rounded-full bg-white py-2.5 pl-2.5 pr-5 text-xs font-semibold text-[#07070A] shadow-[0_18px_40px_-14px_rgba(0,0,0,0.75)] sm:text-sm"
          >
            <span className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-[#E5484D] font-mono text-xs font-bold text-white">{next.step}</span>
            <span className="whitespace-nowrap">Próximo passo: {next.label}</span>
            <span aria-hidden="true" className="animate-bounce">↓</span>
          </a>
          </div>
        );
      })()}
      <div className="relative mx-auto max-w-4xl px-4 sm:px-6 lg:px-8">
        {/* Clean Silicon Valley Editorial Headline — less is more */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-white/12 bg-white/[0.04] px-3.5 py-1 text-[11.5px] font-medium tracking-[-0.01em] text-zinc-300">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
            {publicCampaign ? (individualAlbum?.theme || (scope === 'christmas' ? 'Ensaio de Natal' : 'Ensaio de estúdio')) : copy.eyebrow}
          </span>

          <h1 className="mx-auto mt-5 max-w-2xl font-[family-name:var(--font-sora)] text-[1.95rem] font-semibold leading-[1.08] tracking-[-0.035em] text-white sm:text-[2.75rem] lg:text-[3.25rem]">
            {publicCampaign ? campaign?.title ?? publishedAlbums[0]?.title ?? 'Seu álbum de estúdio' : copy.title}
            <span className="text-[#E5484D]">.</span>
          </h1>

          {individualAlbum?.subtitle && <p className="mx-auto mt-3 max-w-xl text-sm text-zinc-300 sm:text-base">{individualAlbum.subtitle}</p>}
          <p className="mx-auto mt-4 max-w-xl text-[15px] leading-[1.6] text-zinc-400 sm:text-[16.5px]">
            {publicCampaign && !campaignReady ? 'Veja os cenários disponíveis nesta coleção.' : <>
            {publicCampaign ? (petCampaign ? 'Transforme uma foto do seu pet em ' : 'Transforme uma foto sua em ') : copy.subtitlePre}
            <strong className="font-medium text-white">{publicCampaign ? (scope === 'christmas' ? '15 fotos de Natal' : '15 fotos de estúdio') : copy.subtitleStrong1}</strong>
            {publicCampaign ? ' por apenas ' : copy.subtitleMid}
            <strong className="font-medium text-white">{publicCampaign ? `R$ ${offerPrice}` : copy.subtitleStrong2}</strong>
            {publicCampaign ? '. Sem assinatura.' : copy.subtitleEnd}</>}
          </p>
        </motion.div>
      </div>

      {/* Campaign: static, lightweight examples instead of animated ribbon. */}
      {publicCampaign ? <div className="mx-auto mt-6 max-w-xl px-4">
        {heroExamples.length > 0 && <>
          <div className="grid grid-cols-2 gap-3">
            {heroExamples.map((scene, index) => <div key={scene.id} className="overflow-hidden rounded-2xl bg-[#16161D]"><div className="aspect-[4/5]"><img src={scene.src} alt={scene.alt || scene.label} fetchPriority={index === 0 ? 'high' : 'auto'} decoding="async" className="h-full w-full object-cover" /></div><p className="p-2 text-center text-sm">{scene.label}</p></div>)}
          </div>
          <a href="#galeria" className="mt-4 flex min-h-12 items-center justify-center rounded-full bg-white px-5 font-semibold text-[#07070A]">Escolher minhas fotos <ArrowRight className="ml-2 h-4 w-4" /></a>
          <p className="mt-3 text-center text-xs text-zinc-400">Escolha os cenários · Envie sua foto · Pagamento único</p>
        </>}
        {heroExamples.length === 0 && campaign?.scope === 'general' && <a href={`/album/${campaign.seasonalSlug}`} className="mt-4 flex min-h-12 items-center justify-center rounded-full border border-white/15 px-5 text-sm font-medium">Ver coleção de Natal de {campaign.label}</a>}
      </div> : <div className="mt-10">
        <ClayScrollTrack direction="left" distance={190} className="flex w-max gap-4 px-5">
          {[...ribbon, ...ribbon].map((item, idx) => (
            <div
              key={`${item.label}-${idx}`}
              className="group relative w-[185px] shrink-0 overflow-hidden rounded-[22px] border border-white/10 bg-[#0E0E13] p-1.5 shadow-[0_20px_48px_-26px_rgba(0,0,0,0.8)] sm:w-[225px]"
            >
              <div className="relative aspect-[4/5] overflow-hidden rounded-[17px] bg-[#16161D]">
                <img
                  src={item.src}
                  alt={item.label}
                  loading="eager"
                  className="h-full w-full object-cover transition-transform duration-700 ease-out group-hover:scale-105"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent px-3 pb-3 pt-8">
                  <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.14em] text-white/90">
                    {item.label}
                  </span>
                </div>
              </div>
            </div>
          ))}
        </ClayScrollTrack>
      </div>}

      {albumSlug && <div id="criar" className="mt-6 scroll-mt-20">
        <StudioGallery scope={scope} albumSlug={albumSlug} savedPhotoAlbumId={photoDataUrl ? photoAlbumId ?? null : null} />
      </div>}

      {(!publicCampaign || canUploadPhoto) && <div id={publicCampaign ? undefined : "criar"} className="relative mx-auto mt-10 max-w-7xl scroll-mt-24 px-4 sm:px-6 lg:px-8">
        {/* Callout strip above the Studio Dock */}
        {!publicCampaign && <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.48, ease: [0.16, 1, 0.3, 1] }}
          className="mb-4 flex flex-col items-center justify-between gap-4 rounded-[20px] border border-white/10 bg-[#0E0E13] px-6 py-4 text-center sm:flex-row sm:px-7 sm:text-left"
        >
          <div className="space-y-0.5">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-[0.12em] text-[#E5484D]">
              <Sparkles className="h-3.5 w-3.5" />
              {copy.calloutEyebrow}
            </span>
            <h2 className="font-[family-name:var(--font-sora)] text-base font-semibold leading-snug tracking-[-0.02em] text-white sm:text-lg">
              {copy.calloutTitle}
            </h2>
            <p className="text-xs leading-relaxed text-zinc-400 sm:text-[13px]">
              {copy.calloutDesc}
            </p>
          </div>
          <a
            href="#galeria"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-white px-5 py-2.5 text-xs font-medium text-[#07070A] transition-all hover:-translate-y-px hover:bg-zinc-200 sm:text-[13px]"
          >
            {copy.calloutCta}
            <ArrowRight className="h-3.5 w-3.5" />
          </a>
        </motion.div>}

        {/* Sculptural Dark Studio Dock */}
        <motion.div
          initial={false}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.56, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
          className="rounded-[28px] border border-white/10 bg-[#0E0E13] p-6 shadow-[0_24px_64px_-32px_rgba(0,0,0,0.85)] sm:p-9 lg:p-11"
        >
          {/* 6-Step Guided Progress Indicator */}
          {!publicCampaign && (() => {
            const currentStep: GuidedJourneyStepId = !activeOption
              ? 'album'
              : !photoDataUrl
                ? selectionComplete
                  ? 'photo'
                  : 'images'
                : 'login';
            const completedSteps: GuidedJourneyStepId[] = [];
            if (activeOption) completedSteps.push('album');
            if (selectionComplete) completedSteps.push('images');
            if (photoDataUrl) completedSteps.push('photo');
            return (
              <div className="mb-6 rounded-2xl border border-white/10 bg-[#07070A] px-3.5 py-2.5">
                <GuidedStepper variant="dark" currentStep={currentStep} completedSteps={completedSteps} compact />
              </div>
            );
          })()}

          {!publicCampaign && <><div className="flex flex-wrap items-center justify-between gap-3 pb-6 sm:pb-7">
            <div className="flex items-center gap-3.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-white font-mono text-xs font-semibold text-[#07070A]">
                01
              </span>
              <span className="font-[family-name:var(--font-sora)] text-base font-semibold tracking-[-0.02em] text-white sm:text-lg lg:text-xl">
                {publicCampaign ? 'Escolha seu álbum' : copy.step1Title}
              </span>
            </div>
            {activeOption && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-500/15 px-3.5 py-1.5 font-mono text-xs font-semibold text-emerald-300">
                <Check className="h-3.5 w-3.5" /> {activeOption.label}
              </span>
            )}
          </div>

          {expressOptions.length === 0 && (
            <div className="rounded-2xl border border-white/10 bg-[#07070A] p-5 text-sm text-zinc-400">
              {catalogStatus === 'loading' ? 'Carregando referências…' : catalogStatus === 'error' ? 'Não foi possível carregar as referências. Atualize a página para tentar novamente.' : albumSlug ? 'Este álbum não tem referências publicadas no momento. Confira as outras coleções.' : 'Nenhum álbum geral está publicado no momento. As coleções temáticas ficam separadas.'}
            </div>
          )}
          {publicCampaign ? null : albumSlug ? (
            <a href="/estudio#criar" className="mb-4 inline-flex min-h-10 items-center rounded-full border border-white/15 px-4 text-xs font-medium text-zinc-300">Ver outros álbuns</a>
          ) : scope === 'general' ? (
            <a href="?colecao=natal#criar" className="mb-4 inline-flex min-h-10 items-center rounded-full border border-white/15 bg-white/[0.03] px-4 text-xs font-medium text-zinc-300 transition-colors hover:border-white/35 hover:text-white">Ver coleção especial de Natal <ArrowRight className="ml-1 h-3.5 w-3.5" /></a>
          ) : (
            <a href="?colecao=geral#criar" className="mb-4 inline-flex min-h-10 items-center rounded-full border border-white/15 bg-white/[0.03] px-4 text-xs font-medium text-zinc-300 transition-colors hover:border-white/35 hover:text-white">Voltar ao estúdio geral</a>
          )}
          <div
            data-tour="album-options"
            className={`grid ${publicCampaign ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2'} gap-4 lg:gap-5 ${!activeOption ? 'guide-led rounded-[28px] p-2 sm:p-3' : ''} ${
              publicCampaign ? 'md:grid-cols-2' : expressOptions.length <= 5
                ? 'md:grid-cols-5'
                : expressOptions.length === 6
                  ? 'md:grid-cols-3 lg:grid-cols-6'
                  : 'md:grid-cols-3 lg:grid-cols-4'
            }`}
          >
            {expressOptions.map((opt, idx) => {
              const Icon = opt.icon;
              const isSelected = activeOption?.id === opt.id;
              const isFullRowMobile =
                expressOptions.length % 2 === 1 && idx === expressOptions.length - 1;
              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  whileHover={{ y: -4 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => handleSelectOption(opt)}
                  aria-pressed={isSelected}
                  className={`group relative flex flex-col overflow-hidden rounded-[24px] border text-left transition-all duration-200 ${
                    isFullRowMobile && !publicCampaign ? 'col-span-2 md:col-span-1' : ''
                  } ${
                    isSelected
                      ? 'border-[#E5484D] bg-[#E5484D]/10 ring-2 ring-[#E5484D]/40 shadow-md'
                      : 'border-white/10 bg-[#07070A] hover:border-white/30 hover:bg-[#14141B]'
                  }`}
                >
                  <div className={`relative w-full overflow-hidden bg-[#16161D] ${publicCampaign ? "aspect-[8/5]" : "aspect-[4/5]"}`}>
                    {petCampaign && publishedAlbums.find(a => a.id === opt.albumId)?.scenes.some(s => s.referenceSpecies === 'cat') && publishedAlbums.find(a => a.id === opt.albumId)?.scenes.some(s => s.referenceSpecies === 'dog') ? <div className="grid h-full grid-cols-2 gap-1">{(["dog", "cat"] as const).map(species => { const scene = publishedAlbums.find(a => a.id === opt.albumId)?.scenes.find(s => s.referenceSpecies === species); return <div key={species} className="relative overflow-hidden">{scene && <img src={scene.src} alt={species === "dog" ? "Cachorro" : "Gato"} loading="lazy" decoding="async" className="h-full w-full object-cover" />}<span className="absolute bottom-2 left-2 rounded bg-black/70 px-2 py-1 text-xs text-white">{species === "dog" ? "Cachorros" : "Gatos"}</span></div>; })}</div> : <img
                      src={opt.thumb}
                      alt={opt.label}
                      loading="lazy"
                      decoding="async"
                      className="h-full w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105"
                    />}
                    <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
                    {isSelected && (
                      <span className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-[#E5484D] text-white shadow-md">
                        <Check className="h-4 w-4" strokeWidth={2.5} />
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-zinc-400 transition-colors group-hover:text-white sm:h-[18px] sm:w-[18px]" />
                      <strong className="text-sm font-semibold text-white sm:text-base lg:text-[17px]">
                        {opt.label}
                      </strong>
                    </div>
                    <span className="mt-1 text-xs text-zinc-400 sm:text-[13px]">{opt.subtitle}</span>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* ETAPA 1 — Friendly Confirmation Message & Next Step Guidance (hidden once photo is uploaded to reduce clutter) */}
          {activeOption && !photoDataUrl && (() => {
            const conf = getAlbumConfirmationMessage(activeOption.subjectType, activeOption.label);
            return (
              <div
                role="status"
                className={`mt-6 flex flex-col justify-between gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-5 sm:flex-row sm:items-center ${pickedScenes.length === 0 ? 'guide-led' : ''}`}
              >
                <div className="space-y-1">
                  <p className="text-sm font-bold text-emerald-200 sm:text-base">
                    {conf.headline}
                  </p>
                  <p className="text-xs leading-relaxed text-emerald-100/80 sm:text-sm">
                    {conf.guidance}
                  </p>
                </div>
                <a
                  href="#galeria"
                  className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full bg-emerald-500 px-5 py-2.5 text-xs font-bold text-[#07070A] transition-colors hover:bg-emerald-400"
                >
                  Explorar imagens ↓
                </a>
              </div>
            );
          })()}

          </>}

          {/* ETAPA 3 & 4 — Photo Upload -> Unified Modern Review & Checkout */}
          {activeOption && canUploadPhoto && (
            <motion.div
              id="etapa-sua-foto"
              ref={uploadStepRef}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className={publicCampaign ? "scroll-mt-24" : "mt-8 scroll-mt-24 border-t border-white/10 pt-7"}
            >
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleFileChange(e.target.files?.[0])}
              />
              <input
                ref={cameraInputRef}
                type="file"
                accept="image/*"
                capture="user"
                className="hidden"
                onChange={(e) => void handleFileChange(e.target.files?.[0])}
              />

              {!photoDataUrl ? (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-5">
                    <div className="flex items-center gap-3.5">
                      <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#E5484D] font-mono text-xs font-semibold text-white">
                        03
                      </span>
                      <div>
                        <p className="text-base font-semibold text-white sm:text-lg">
                          {publicCampaign ? (activeOption.subjectType === 'pet' ? 'Envie uma foto do seu pet' : 'Agora envie sua foto') : 'Agora envie uma foto sua para criarmos suas novas imagens!'}
                        </p>
                        <p className="text-xs text-zinc-400 sm:text-sm">{activeOption.uploadHint}</p>
                      </div>
                    </div>
                    <span className="font-mono text-xs text-zinc-500">JPG · PNG · WebP</span>
                  </div>

                  <div className={`${pickedScenes.length > 0 ? 'guide-led' : ''} rounded-[24px] border-2 border-dashed border-white/15 bg-[#07070A] px-6 py-10 text-center`}>
                    <span className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border border-white/15 bg-white/[0.05] text-white shadow-sm">
                      {preparing ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : (
                        <Camera className="h-6 w-6" />
                      )}
                    </span>
                    <p className="mt-3 text-base font-semibold text-white sm:text-lg">
                      {preparing ? copy.uploadPreparing : copy.uploadCta}
                    </p>
                    <p className="mt-1 text-xs text-zinc-400 sm:text-sm">{copy.uploadHint}</p>
                    <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
                      <button
                        type="button"
                        disabled={preparing}
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-xs font-bold text-[#07070A] transition-colors hover:bg-zinc-200 sm:text-sm"
                      >
                        Escolher da galeria
                      </button>
                      <button
                        type="button"
                        disabled={preparing}
                        onClick={() => cameraInputRef.current?.click()}
                        className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.04] px-6 py-3 text-xs font-bold text-white transition-colors hover:bg-white/10 sm:text-sm"
                      >
                        <Camera className="h-4 w-4" /> Tirar foto agora
                      </button>
                    </div>
                  </div>
                </>
              ) : (
                <div ref={generateStepRef} data-tour="generate" className={publicCampaign ? "mx-auto max-w-xl" : "grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start lg:gap-8"}>
                  {/* LEFT COLUMN — Clean Scene Selection Mode */}
                  {!publicCampaign && <div className="space-y-4 lg:col-span-7">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                          Escolha das cenas
                        </p>
                        <h3 className="mt-0.5 font-[family-name:var(--font-sora)] text-lg font-semibold tracking-[-0.02em] text-white sm:text-xl">
                          Como prefere montar seu álbum?
                        </h3>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${
                          pickedScenes.length > 0
                            ? 'bg-emerald-500/15 text-emerald-300'
                            : 'bg-white/[0.06] text-zinc-300'
                        }`}
                      >
                        {pickedScenes.length > 0 && <Check className="h-3.5 w-3.5" strokeWidth={2.5} />}
                        {pickedScenes.length > 0
                          ? `${pickedScenes.length} de ${MAX_SELECTED_ALBUM_SCENES} selecionadas`
                          : `${MAX_SELECTED_ALBUM_SCENES} cenas inclusas`}
                      </span>
                    </div>

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                      {/* Recommended: 1-Click Automatic Selection */}
                      <button
                        type="button"
                        onClick={handleAutoSelect15FromHero}
                        className={`group relative flex flex-col justify-between rounded-[20px] border p-5 text-left transition-all duration-200 ${
                          pickedScenes.length > 0 && Boolean(autoSelectNotice)
                            ? 'border-white bg-white/[0.06] ring-1 ring-white/40'
                            : 'border-white/10 bg-[#07070A] hover:border-white/30 hover:bg-white/[0.04]'
                        }`}
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#07070A]">
                              <Sparkles className="h-4 w-4 text-[#E5484D]" />
                            </span>
                            <span className="rounded-full bg-[#E5484D]/15 px-2.5 py-0.5 text-[11px] font-semibold text-[#FF6B70]">
                              Mais rápido
                            </span>
                          </div>
                          <h4 className="mt-4 text-[15px] font-semibold tracking-[-0.01em] text-white">
                            Seleção automática
                          </h4>
                          <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">
                            Selecionamos as 15 melhores cenas do álbum em 1 clique.
                          </p>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3.5 text-xs font-semibold text-white">
                          <span>
                            {pickedScenes.length > 0 && autoSelectNotice
                              ? '15 cenas selecionadas'
                              : 'Selecionar 15 cenas'}
                          </span>
                          {pickedScenes.length > 0 && autoSelectNotice ? (
                            <span className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[#07070A]">
                              <Check className="h-3 w-3" strokeWidth={3} />
                            </span>
                          ) : (
                            <ArrowRight className="h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 group-hover:translate-x-0.5 group-hover:text-white" />
                          )}
                        </div>
                      </button>

                      {/* Manual Selection in Gallery */}
                      <a
                        href="#galeria"
                        className="group flex flex-col justify-between rounded-[20px] border border-white/10 bg-[#07070A] p-5 text-left transition-all duration-200 hover:border-white/30 hover:bg-white/[0.04]"
                      >
                        <div>
                          <div className="flex items-center justify-between gap-2">
                            <span className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 bg-white/[0.05] text-white">
                              <LayoutGrid className="h-4 w-4" />
                            </span>
                            <span className="font-mono text-[11px] font-medium text-zinc-400">
                              {pickedScenes.length}/{MAX_SELECTED_ALBUM_SCENES}
                            </span>
                          </div>
                          <h4 className="mt-4 text-[15px] font-semibold tracking-[-0.01em] text-white">
                            Escolher na galeria
                          </h4>
                          <p className="mt-1 text-[13px] leading-relaxed text-zinc-400">
                            Navegue pelos cenários abaixo e escolha um por um.
                          </p>
                        </div>

                        <div className="mt-4 flex items-center justify-between border-t border-white/10 pt-3.5 text-xs font-semibold text-white">
                          <span>Explorar galeria</span>
                          <ArrowDown className="h-3.5 w-3.5 text-zinc-400 transition-transform duration-200 group-hover:translate-y-0.5 group-hover:text-white" />
                        </div>
                      </a>
                    </div>

                    {/* Visual confirmation strip when scenes are picked, or calm auto-curate reassurance */}
                    {pickedScenes.length > 0 ? (
                      <div
                        role="status"
                        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-white/10 bg-[#07070A] px-4 py-3"
                      >
                        <div className="flex items-center gap-3">
                          <div className="flex -space-x-2">
                            {pickedScenes.slice(0, 6).map((s) => (
                              <img
                                key={s.id}
                                src={s.src}
                                alt={s.title}
                                className="h-9 w-8 rounded-lg border-2 border-[#07070A] object-cover object-top shadow-xs"
                              />
                            ))}
                            {pickedScenes.length > 6 && (
                              <span className="inline-flex h-9 w-8 items-center justify-center rounded-lg border-2 border-[#07070A] bg-white font-mono text-[10px] font-bold text-[#07070A]">
                                +{pickedScenes.length - 6}
                              </span>
                            )}
                          </div>
                          <p className="text-xs font-medium text-white">
                            {pickedScenes.length} {pickedScenes.length === 1 ? 'cena pronta' : 'cenas prontas'} para gerar
                          </p>
                        </div>
                        <a
                          href="#galeria"
                          className="text-xs font-semibold text-zinc-400 underline underline-offset-4 transition-colors hover:text-white"
                        >
                          Personalizar
                        </a>
                      </div>
                    ) : (
                      <p className="text-xs leading-relaxed text-zinc-400">
                        Pode clicar direto em <strong className="font-medium text-white">{publicCampaign ? 'Continuar para meu álbum' : copy.generateCta}</strong> se preferir — selecionamos automaticamente as 15 melhores cenas do álbum {activeOption.label}.
                      </p>
                    )}
                  </div>

                  }
                  {/* RIGHT COLUMN — Clean Single-Surface Editorial Order Summary */}
                  <div className="rounded-[24px] border border-white/10 bg-[#07070A] p-5 sm:p-6 lg:col-span-5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-zinc-400">
                        Resumo do pedido
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-300">
                        <Check className="h-3 w-3" strokeWidth={2.5} /> Tudo pronto
                      </span>
                    </div>

                    {/* Unified Photo + Album Row (zero duplication) */}
                    <div className="mt-4 flex items-center justify-between gap-3 border-b border-white/10 pb-4">
                      <div className="flex min-w-0 items-center gap-3.5">
                        <div className="relative shrink-0">
                          <img
                            src={photoDataUrl}
                            alt="Sua foto enviada"
                            title={photoName || 'Sua foto'}
                            className="h-14 w-14 rounded-2xl border border-white/15 object-cover shadow-xs"
                          />
                          <span
                            aria-hidden="true"
                            className="absolute -bottom-1 -right-1 flex h-5 w-5 items-center justify-center rounded-full bg-emerald-500 text-[#07070A] ring-2 ring-[#07070A]"
                          >
                            <Check className="h-3 w-3" strokeWidth={3} />
                          </span>
                        </div>
                        <div className="min-w-0">
                          <p className="truncate text-[15px] font-semibold text-white">
                            {activeOption.label}
                          </p>
                          <p className="truncate text-xs text-zinc-400">
                            {activeOption.subtitle} · Foto salva
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-300 transition-colors hover:border-white/35 hover:text-white"
                      >
                        <RefreshCw className="h-3 w-3" /> Trocar
                      </button>
                    </div>

                    {/* Clean Hairline Details */}
                    <dl className="mt-4 space-y-2.5 text-xs sm:text-[13px]">
                      <div className="flex items-center justify-between gap-2">
                        <dt className="text-zinc-400">Cenários</dt>
                        <dd className="font-semibold text-white">
                          {pickedScenes.length > 0
                            ? `${pickedScenes.length} selecionadas`
                            : '15 cenas (seleção automática)'}
                        </dd>
                      </div>
                      {publicCampaign && <div className="flex items-center justify-between gap-2">
                        <dt className="text-zinc-400">Referências</dt>
                        <dd><a href="#galeria" className="font-medium text-white underline underline-offset-2">Editar seleção</a></dd>
                      </div>}
                      {!publicCampaign && (<div className="flex items-center justify-between gap-2">
                        <dt className="text-zinc-400">1ª prévia</dt>
                        <dd className="font-semibold text-emerald-400">Grátis</dd>
                      </div>)}
                    </dl>

                    <div className="mt-4 flex items-baseline justify-between border-t border-white/10 pt-4">
                      <div>
                        <span className="block text-xs font-medium text-zinc-300">Álbum completo</span>
                        <span className="text-[11px] text-zinc-500">{publicCampaign ? "Pix · pagamento único" : "Pix ou até 5x · sem mensalidade"}</span>
                      </div>
                      <strong className="font-[family-name:var(--font-sora)] text-2xl font-bold tracking-[-0.03em] text-white">
                        R$ {SINGLE_ALBUM_OFFER.priceBrl.toFixed(2).replace('.', ',')}
                      </strong>
                    </div>

                    {validatingPhoto && (
                      <div className="mt-4 flex items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-3.5 py-2.5 text-xs text-zinc-300">
                        <Loader2 className="h-3.5 w-3.5 animate-spin text-white" />
                        Verificando compatibilidade da foto com o álbum…
                      </div>
                    )}

                    {!validatingPhoto && isPhotoBlocked && photoValidation && (
                      <div
                        role="alert"
                        className="mt-4 rounded-xl border border-[#E5484D]/40 bg-[#E5484D]/10 p-3.5 text-xs text-white"
                      >
                        <p className="font-semibold text-[#FF8086]">{photoValidation.title}</p>
                        <p className="mt-1 leading-relaxed text-zinc-300">{photoValidation.message}</p>
                        {photoValidation.suggestion && (
                          <p className="mt-1 leading-relaxed text-zinc-300">{photoValidation.suggestion}</p>
                        )}
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#07070A] hover:bg-zinc-200"
                          >
                            Enviar outra foto
                          </button>
                          {photoValidation.suggestedCategory &&
                            (() => {
                              const suggestedOpt = expressOptions.find(
                                (o) => o.subjectType === photoValidation.suggestedCategory,
                              );
                              if (!suggestedOpt) return null;
                              return (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setPhotoCategory(suggestedOpt.subjectType);
                                    setSelectedId(suggestedOpt.id);
                                    setPhotoValidation(null);
                                    setUploadError('');
                                    persistPhotoDraft(
                                      photoDataUrl,
                                      photoMime,
                                      photoName || 'foto-cliente.jpg',
                                      suggestedOpt,
                                    );
                                  }}
                                  className="rounded-full border border-white/25 bg-white/[0.06] px-3.5 py-1.5 text-[11px] font-semibold text-white hover:bg-white/15"
                                >
                                  Usar álbum {suggestedOpt.label}
                                </button>
                              );
                            })()}
                        </div>
                      </div>
                    )}

                    {!validatingPhoto && needsPhotoConfirmation && photoValidation && (
                      <div
                        role="status"
                        className="mt-4 rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 text-xs text-amber-100"
                      >
                        <p className="font-semibold text-amber-200">{photoValidation.title}</p>
                        <p className="mt-1 leading-relaxed text-amber-100/85">{photoValidation.message}</p>
                        <div className="mt-3 flex flex-wrap gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setPhotoValidationConfirmed(true);
                              setUploadError('');
                            }}
                            className="rounded-full bg-white px-3.5 py-1.5 text-[11px] font-semibold text-[#07070A] hover:bg-zinc-200"
                          >
                            Confirmar e continuar
                          </button>
                          <button
                            type="button"
                            onClick={() => fileInputRef.current?.click()}
                            className="rounded-full border border-amber-400/40 bg-amber-500/10 px-3.5 py-1.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-500/20"
                          >
                            Trocar foto
                          </button>
                        </div>
                      </div>
                    )}

                    {!hasCompleteOffer && <p role="status" className="mt-4 text-sm text-amber-200">Este álbum ainda não tem 15 cenários disponíveis para compra.</p>}
                    <button
                      type="button"
                      disabled={preparing || validatingPhoto || isPhotoBlocked || needsPhotoConfirmation || !hasCompleteOffer || (publicCampaign && (!selectionComplete || photoAlbumId !== activeOption.albumId))}
                      onClick={() => void handleGenerateClick()}
                      className="group mt-5 inline-flex w-full items-center justify-center gap-2 rounded-full bg-white px-6 py-4 text-sm font-semibold text-[#07070A] shadow-[0_12px_28px_-12px_rgba(255,255,255,0.25)] transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-200 disabled:cursor-not-allowed disabled:opacity-50 sm:text-[15px]"
                    >
                      {preparing || validatingPhoto ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Sparkles className="h-4 w-4 text-[#E5484D]" />
                      )}
                      {publicCampaign ? 'Continuar para meu álbum' : copy.generateCta}
                      <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" />
                    </button>

                    <p className="mt-3 text-center text-[11px] leading-relaxed text-zinc-500">
                      Login rápido na próxima etapa — seu pedido fica salvo.
                    </p>
                  </div>
                </div>
              )}

              {uploadError && (
                <p className="mt-2.5 text-xs font-medium text-[#E5484D] sm:text-sm">{uploadError}</p>
              )}
            </motion.div>
          )}

          {/* Hairline minimalist trust footer */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-white/10 pt-5 text-xs text-zinc-400 sm:text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="inline-flex items-center gap-2 font-medium text-white">
                <ShieldCheck className="h-4 w-4 text-emerald-400" /> {publicCampaign ? (campaignReady ? `15 fotos · R$ ${offerPrice} · Pagamento único` : 'Coleção em preparação') : copy.trustMain}
              </span>
              <span className="hidden sm:inline">·</span>
              <span>{copy.trustNoSub}</span>
              <span className="hidden sm:inline">·</span>
              <span>{copy.trustFidelity}</span>
            </div>
            {!publicCampaign && <a
              href="#galeria"
              className="font-semibold text-white underline underline-offset-4 transition-colors hover:text-[#E5484D]"
            >
              {catalogStatus === 'loading' ? 'Carregando cenários…' : campaignExamples.length ? `Explorar ${campaignExamples.length} cenários ↓` : 'Ver disponibilidade ↓'}
            </a>}
          </div>
        </motion.div>
      </div>}

      {/* Fast Account Modal (WhatsApp or Email + Password only) */}
      {showAuthModal && (
        <Suspense fallback={null}>
          <LazyQuickAccountModal
            open
            source="album"
            publicAlbum={albumSlug && activeOption ? { slug: albumSlug, albumId: activeOption.albumId } : undefined}
            albumLabel={activeOption ? `Álbum de Estúdio · ${activeOption.label} (15 postagens)` : 'Álbum de Estúdio (15 postagens)'}
            onClose={() => setShowAuthModal(false)}
            onSuccess={() => {
              setShowAuthModal(false);
              persistExpressDraftAndRedirect();
            }}
          />
        </Suspense>
      )}
    </section>
  );
}

import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { motion } from 'framer-motion';
import {
  ArrowRight,
  Baby,
  Camera,
  Check,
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
  NATAL_ALBUM_ID,
  PET_ALBUM_ID,
  type AlbumSubjectType,
  type StudioAlbum,
} from '@/lib/studio/albums-catalog';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import {
  createCompactPreviewDataUrl,
  saveStudioAlbumDraft,
} from '@/lib/onboarding/unified-session';
import { ClayScrollTrack } from '@/components/landing/clay-motion';

const LazyQuickAccountModal = lazy(() =>
  import('@/components/auth/quick-account-modal').then((m) => ({
    default: m.QuickAccountModal,
  })),
);

const HERO_GALLERY_RIBBON = [
  { src: '/images/christmas/natal-produto-globo-cristal-neve.jpg', label: 'Produto · Globo 2K' },
  { src: '/images/pets/pet-bengalas-neve-cachorro.jpg', label: 'Pet · Editorial 2K' },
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

export function StudioHero() {
  const fetchPublished = useServerFn(getPublishedStudioAlbums);
  const [publishedAlbums, setPublishedAlbums] = useState<StudioAlbum[]>([]);
  const [selectedId, setSelectedId] = useState<ExpressSubjectId | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string>('');
  const [photoMime, setPhotoMime] = useState<string>('image/jpeg');
  const [photoName, setPhotoName] = useState<string>('');
  const [uploadError, setUploadError] = useState<string>('');
  const [preparing, setPreparing] = useState(false);
  const [showAuthModal, setShowAuthModal] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const uploadStepRef = useRef<HTMLDivElement | null>(null);
  const generateStepRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    let active = true;
    void fetchPublished({ data: { surface: 'estudio' } })
      .then((res) => {
        if (active && res.ok && res.albums.length > 0) {
          setPublishedAlbums(res.albums);
        }
      })
      .catch(() => {
        // Keep built-in fallback options if server call fails offline
      });
    return () => {
      active = false;
    };
  }, [fetchPublished]);

  const expressOptions = useMemo<ExpressOption[]>(() => {
    if (publishedAlbums.length === 0) return DEFAULT_EXPRESS_OPTIONS;
    const byId = new Map(publishedAlbums.map((a) => [a.id, a]));

    const baseOptions = DEFAULT_EXPRESS_OPTIONS.map((opt) => {
      const matched = byId.get(opt.albumId);
      if (!matched) return opt;
      const customCover = matched.scenes.find((s) => s.isBuiltIn === false || Boolean(s.storagePath))?.src;
      return {
        ...opt,
        thumb: customCover || opt.thumb,
      };
    });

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
          : `${album.scenes.length} ${album.scenes.length === 1 ? 'cenário' : 'cenários'} 2K`,
      uploadHint: uploadHintForSubject(album.subjectType),
      thumb: album.coverSrc || album.scenes[0]?.src || '/images/christmas/natal-mulher-bola-gigante-casaco.jpg',
      albumId: album.id,
      icon: iconForSubject(album.subjectType),
    }));

    return [...baseOptions, ...customOptions];
  }, [publishedAlbums]);

  const activeOption = expressOptions.find((o) => o.id === selectedId) ?? null;

  const handleSelectOption = (opt: ExpressOption) => {
    setSelectedId(opt.id);
    setUploadError('');
    window.setTimeout(() => {
      uploadStepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
    }, 90);
  };

  const handleFileChange = async (file: File | null | undefined) => {
    if (!file) return;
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

      const compactUrl = await createCompactPreviewDataUrl(file, 1400);
      if (!compactUrl) {
        setUploadError('Não foi possível ler essa imagem. Tente outra foto da galeria.');
        return;
      }
      const mimeMatch = /^data:([^;]+);base64,/.exec(compactUrl);
      setPhotoDataUrl(compactUrl);
      setPhotoMime(mimeMatch?.[1] || file.type || 'image/jpeg');
      setPhotoName(file.name || 'foto-cliente.jpg');
      window.setTimeout(() => {
        generateStepRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      }, 120);
    } catch {
      setUploadError('Não foi possível ler essa imagem. Tente outra foto da galeria.');
    } finally {
      setPreparing(false);
    }
  };

  const persistExpressDraftAndRedirect = () => {
    if (!activeOption || !photoDataUrl) return;
    try {
      window.sessionStorage.setItem(
        EXPRESS_UPLOAD_STORAGE_KEY,
        JSON.stringify({
          dataUrl: photoDataUrl,
          mime: photoMime,
          fileName: photoName,
          subject: activeOption.subjectType,
          albumId: activeOption.albumId,
          autoGenerate: true,
          createdAt: Date.now(),
        }),
      );
    } catch {
      // sessionStorage quota fallback handled by unified session below
    }

    saveStudioAlbumDraft({
      albumId: activeOption.albumId,
      stage: 'config',
      typeId: activeOption.subjectType,
      typeTitle: activeOption.label,
      imageCount: 15,
      uploadedImageDataUrl: photoDataUrl,
      uploadedImageName: photoName,
    });

    const targetUrl = `/space?view=studio&album=${encodeURIComponent(activeOption.albumId)}&subject=${encodeURIComponent(activeOption.subjectType)}&autogen=1`;
    window.location.assign(targetUrl);
  };

  const handleGenerateClick = async () => {
    if (!activeOption || !photoDataUrl) return;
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
      className="relative overflow-x-clip bg-[#FAF9F6] pt-28 pb-20 text-[#111111] sm:pt-36 lg:pb-24"
    >
      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* Editorial Museum Headline */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-[#E7E5DF] bg-white px-4 py-1.5 font-mono text-[11px] font-semibold uppercase tracking-[0.18em] text-[#52525B] shadow-sm">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
            Estúdio de Fotografia 2K com IA · 1ª prévia grátis
          </span>

          <h1 className="mx-auto mt-6 max-w-4xl font-[family-name:var(--font-sora)] text-[2.35rem] font-semibold leading-[1.03] tracking-[-0.045em] text-[#111111] sm:text-[3.75rem] lg:text-[4.65rem]">
            1 foto do celular. 15 fotos de estúdio 2K prontas para vender
            <span className="text-[#E5484D]">.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-[16px] leading-[1.6] text-[#52525B] sm:text-[18px]">
            Fidelidade absoluta ao seu produto, pet ou retrato. Gere sua{' '}
            <strong className="font-semibold text-[#111111]">1ª prévia real grátis</strong> em segundos e libere o álbum completo por{' '}
            <strong className="font-semibold text-[#111111]">R$ 50 no Pix ou em até 5x no cartão</strong> — sem mensalidade.
          </p>
        </motion.div>
      </div>

      {/* Continuous Scroll-Scrubbed 2K Museum Editorial Ribbon */}
      <div className="mt-12">
        <ClayScrollTrack direction="left" distance={190} className="flex w-max gap-4 px-5">
          {[...HERO_GALLERY_RIBBON, ...HERO_GALLERY_RIBBON].map((item, idx) => (
            <div
              key={`${item.label}-${idx}`}
              className="group relative w-[185px] shrink-0 overflow-hidden rounded-[22px] border border-[#E7E5DF] bg-white p-1.5 shadow-[0_20px_48px_-26px_rgba(17,17,17,0.2)] sm:w-[225px]"
            >
              <div className="relative aspect-[4/5] overflow-hidden rounded-[17px] bg-[#F3F1EC]">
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
      </div>

      <div id="criar" className="relative mx-auto mt-14 max-w-7xl scroll-mt-24 px-4 sm:px-6 lg:px-8">
        {/* High-Conversion Commercial Callout Banner */}
        <motion.div
          initial={{ opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="mb-6 flex flex-col items-center justify-between gap-4 rounded-[26px] border border-[#111111]/10 bg-[#111111] px-6 py-6 text-center text-white shadow-[0_24px_64px_-24px_rgba(17,17,17,0.45)] sm:flex-row sm:px-9 sm:py-7 sm:text-left"
        >
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-2 rounded-full bg-[#E5484D]/20 px-3 py-1 font-mono text-[10.5px] font-bold uppercase tracking-[0.16em] text-[#FF8084]">
              <Sparkles className="h-3 w-3" />
              IA de Estúdio 2K · Resultado Imediato
            </span>
            <h2 className="font-[family-name:var(--font-sora)] text-xl font-bold leading-tight tracking-[-0.025em] text-white sm:text-2xl lg:text-[1.85rem]">
              COM APENAS UM CLIQUE, VOCÊ CRIA 15 POSTAGENS!
            </h2>
            <p className="text-xs text-zinc-300 sm:text-sm">
              Escolha o álbum abaixo, envie 1 foto do celular e receba 15 imagens prontas para Instagram, WhatsApp e anúncios.
            </p>
          </div>
          <a
            href="#galeria"
            className="inline-flex shrink-0 items-center justify-center gap-2 rounded-full bg-[#E5484D] px-6 py-3.5 text-xs font-bold uppercase tracking-[0.06em] text-white shadow-lg shadow-[#E5484D]/30 transition-all hover:-translate-y-0.5 hover:bg-[#d13b40] sm:text-sm"
          >
            Escolher fotos do álbum
            <ArrowRight className="h-4 w-4" />
          </a>
        </motion.div>

        {/* Sculptural White Clay Studio Dock */}
        <motion.div
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.72, delay: 0.12, ease: [0.22, 1, 0.36, 1] }}
          className="rounded-[32px] border border-[#E7E5DF] bg-white p-6 shadow-[0_32px_90px_-32px_rgba(17,17,17,0.16)] sm:p-10 lg:p-12"
        >
          <div className="flex flex-wrap items-center justify-between gap-3 pb-6 sm:pb-7">
            <div className="flex items-center gap-3.5">
              <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#111111] font-mono text-xs font-semibold text-white">
                01
              </span>
              <span className="font-[family-name:var(--font-sora)] text-lg font-semibold tracking-[-0.02em] text-[#111111] sm:text-xl lg:text-2xl">
                Escolha o que você quer fotografar em 2K
              </span>
            </div>
            {activeOption && (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3.5 py-1.5 font-mono text-xs font-semibold text-emerald-700">
                <Check className="h-3.5 w-3.5" /> {activeOption.label}
              </span>
            )}
          </div>

          <div
            className={`grid grid-cols-2 gap-4 lg:gap-5 ${
              expressOptions.length <= 5
                ? 'md:grid-cols-5'
                : expressOptions.length === 6
                  ? 'md:grid-cols-3 lg:grid-cols-6'
                  : 'md:grid-cols-3 lg:grid-cols-4'
            }`}
          >
            {expressOptions.map((opt, idx) => {
              const Icon = opt.icon;
              const isSelected = selectedId === opt.id;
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
                    isFullRowMobile ? 'col-span-2 md:col-span-1' : ''
                  } ${
                    isSelected
                      ? 'border-[#111111] bg-[#FAF9F6] ring-2 ring-[#111111]/15 shadow-md'
                      : 'border-[#E7E5DF] bg-[#FAF9F6] hover:border-[#111111]/40 hover:bg-white'
                  }`}
                >
                  <div className="relative aspect-[4/5] w-full overflow-hidden bg-[#F3F1EC]">
                    <img
                      src={opt.thumb}
                      alt={opt.label}
                      loading="eager"
                      className="h-full w-full object-cover object-top transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/45 via-transparent to-transparent" />
                    {isSelected && (
                      <span className="absolute right-3 top-3 flex h-7 w-7 items-center justify-center rounded-full bg-[#E5484D] text-white shadow-md">
                        <Check className="h-4 w-4" strokeWidth={2.5} />
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-4 sm:p-5">
                    <div className="flex items-center gap-2">
                      <Icon className="h-4 w-4 shrink-0 text-[#71717A] transition-colors group-hover:text-[#111111] sm:h-[18px] sm:w-[18px]" />
                      <strong className="text-sm font-semibold text-[#111111] sm:text-base lg:text-[17px]">
                        {opt.label}
                      </strong>
                    </div>
                    <span className="mt-1 text-xs text-[#71717A] sm:text-[13px]">{opt.subtitle}</span>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* STEP 2 — Instant High-Quality Photo Upload */}
          {activeOption && (
            <motion.div
              ref={uploadStepRef}
              initial={{ opacity: 0, y: 12 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="mt-8 border-t border-[#E7E5DF] pt-7"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-5">
                <div className="flex items-center gap-3.5">
                  <span className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#E5484D] font-mono text-xs font-semibold text-white">
                    02
                  </span>
                  <div>
                    <p className="text-base font-semibold text-[#111111] sm:text-lg">
                      Envie 1 foto nítida
                    </p>
                    <p className="text-xs text-[#52525B] sm:text-sm">{activeOption.uploadHint}</p>
                  </div>
                </div>
                <span className="font-mono text-xs text-[#71717A]">JPG · PNG · WebP</span>
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => void handleFileChange(e.target.files?.[0])}
              />

              {!photoDataUrl ? (
                <button
                  type="button"
                  disabled={preparing}
                  onClick={() => fileInputRef.current?.click()}
                  className="group flex w-full flex-col items-center justify-center gap-3.5 rounded-[24px] border-2 border-dashed border-[#D6D3CB] bg-[#FAF9F6] px-6 py-12 text-center transition-all duration-300 hover:border-[#111111] hover:bg-white"
                >
                  <span className="flex h-14 w-14 items-center justify-center rounded-full border border-[#E7E5DF] bg-white text-[#111111] shadow-sm transition-transform duration-300 group-hover:scale-105">
                    {preparing ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      <Camera className="h-6 w-6" />
                    )}
                  </span>
                  <div>
                    <span className="block text-base font-semibold text-[#111111] sm:text-lg">
                      {preparing ? 'Preparando sua foto…' : 'Toque aqui para enviar sua foto'}
                    </span>
                    <span className="mt-1 block text-xs text-[#52525B] sm:text-sm">
                      Celular ou computador · boa iluminação garante máxima fidelidade em 2K
                    </span>
                  </div>
                </button>
              ) : (
                <div
                  ref={generateStepRef}
                  className="flex flex-col gap-5 rounded-[24px] border border-[#E7E5DF] bg-[#FAF9F6] p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
                >
                  <div className="flex items-center gap-4">
                    <img
                      src={photoDataUrl}
                      alt="Foto enviada"
                      className="h-24 w-24 shrink-0 rounded-2xl border border-[#E7E5DF] object-cover shadow-sm"
                    />
                    <div>
                      <div className="inline-flex items-center gap-1.5 font-mono text-xs font-semibold text-emerald-700">
                        <Check className="h-4 w-4" /> Foto pronta
                      </div>
                      <p className="mt-1 text-base font-semibold text-[#111111] sm:text-lg">
                        1ª prévia real grátis · {activeOption.label}
                      </p>
                      <p className="mt-1 text-xs text-[#52525B] sm:text-sm">
                        Depois libere todas as <strong className="text-[#111111]">15 postagens em 2K por R$ 50 no Pix ou em até 5x no cartão</strong> (R$ 3,33/foto à vista · sem mensalidade)
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-2 inline-flex items-center gap-1.5 text-xs font-medium text-[#52525B] underline underline-offset-4 hover:text-[#111111] sm:text-sm"
                      >
                        <RefreshCw className="h-3.5 w-3.5" /> Trocar imagem
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={preparing}
                    onClick={() => void handleGenerateClick()}
                    className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#111111] px-8 py-4 text-sm font-semibold text-white shadow-sm transition-all duration-300 hover:-translate-y-0.5 hover:bg-black disabled:opacity-60 sm:w-auto sm:shrink-0 sm:text-[15px]"
                  >
                    {preparing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4 text-[#E5484D]" />
                    )}
                    Ver 1ª prévia grátis
                    <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-0.5" />
                  </button>
                </div>
              )}

              {uploadError && (
                <p className="mt-2.5 text-xs font-medium text-[#E5484D] sm:text-sm">{uploadError}</p>
              )}
            </motion.div>
          )}

          {/* Hairline minimalist trust footer */}
          <div className="mt-8 flex flex-wrap items-center justify-between gap-3 border-t border-[#E7E5DF] pt-5 text-xs text-[#52525B] sm:text-sm">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
              <span className="inline-flex items-center gap-2 font-medium text-[#111111]">
                <ShieldCheck className="h-4 w-4 text-emerald-600" /> 1ª prévia grátis · R$ 50 no Pix ou em até 5x no cartão
              </span>
              <span className="hidden sm:inline">·</span>
              <span>Sem mensalidade</span>
              <span className="hidden sm:inline">·</span>
              <span>Fidelidade absoluta ao seu produto</span>
            </div>
            <a
              href="#galeria"
              className="font-semibold text-[#111111] underline underline-offset-4 transition-colors hover:text-[#E5484D]"
            >
              Explorar 24+ cenários 2K ↓
            </a>
          </div>
        </motion.div>
      </div>

      {/* Fast Account Modal (WhatsApp or Email + Password only) */}
      {showAuthModal && (
        <Suspense fallback={null}>
          <LazyQuickAccountModal
            open
            source="album"
            albumLabel={activeOption ? `Álbum de Natal · ${activeOption.label} (15 fotos)` : 'Álbum de Natal (15 fotos)'}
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

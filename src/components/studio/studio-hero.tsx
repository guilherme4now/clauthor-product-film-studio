import { useRef, useState } from 'react';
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
} from 'lucide-react';
import { QuickAccountModal } from '@/components/auth/quick-account-modal';
import { supabase } from '@/lib/supabase';
import { NATAL_ALBUM_ID, PET_ALBUM_ID } from '@/lib/studio/albums-catalog';
import {
  createCompactPreviewDataUrl,
  saveStudioAlbumDraft,
} from '@/lib/onboarding/unified-session';

export type ExpressSubjectId = 'pet' | 'bebe' | 'homem' | 'mulher' | 'produto';

interface ExpressOption {
  id: ExpressSubjectId;
  label: string;
  subtitle: string;
  uploadHint: string;
  thumb: string;
  albumId: string;
  icon: typeof PawPrint;
}

const EXPRESS_OPTIONS: ExpressOption[] = [
  {
    id: 'pet',
    label: 'Pet',
    subtitle: 'Gato ou cachorro',
    uploadHint: 'Foto nítida do rostinho do seu pet bem iluminado e de frente.',
    thumb: '/images/pets/pet-bengalas-neve-cachorro.jpg',
    albumId: PET_ALBUM_ID,
    icon: PawPrint,
  },
  {
    id: 'bebe',
    label: 'Bebê',
    subtitle: 'Menino ou menina',
    uploadHint: 'Foto clara e de frente do rostinho do bebê, sem filtros pesados.',
    thumb: '/images/christmas/natal-bebe-negro-meu-primeiro-natal.jpg',
    albumId: NATAL_ALBUM_ID,
    icon: Baby,
  },
  {
    id: 'homem',
    label: 'Homem',
    subtitle: 'Ensaio masculino',
    uploadHint: 'Selfie ou retrato nítido de frente com boa iluminação no rosto.',
    thumb: '/images/christmas/natal-homem-boneco-neve-alpes.jpg',
    albumId: NATAL_ALBUM_ID,
    icon: User,
  },
  {
    id: 'mulher',
    label: 'Mulher',
    subtitle: 'Ensaio feminino',
    uploadHint: 'Selfie ou retrato nítido de frente com boa luz e rosto visível.',
    thumb: '/images/christmas/natal-mulher-bola-gigante-casaco.jpg',
    albumId: NATAL_ALBUM_ID,
    icon: User,
  },
  {
    id: 'produto',
    label: 'Seu Produto',
    subtitle: 'Foto comercial HD',
    uploadHint: 'Foto nítida do produto com o rótulo legível e boa iluminação.',
    thumb: '/images/christmas/natal-produto-bengala-serum.jpg',
    albumId: NATAL_ALBUM_ID,
    icon: Package,
  },
];

export const EXPRESS_UPLOAD_STORAGE_KEY = 'clauthor_express_upload_v1';

export function StudioHero() {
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

  const activeOption = EXPRESS_OPTIONS.find((o) => o.id === selectedId) ?? null;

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
          subject: activeOption.id,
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
      typeId: activeOption.id,
      typeTitle: activeOption.label,
      imageCount: 15,
      uploadedImageDataUrl: photoDataUrl,
      uploadedImageName: photoName,
    });

    const targetUrl = `/space?view=studio&album=${encodeURIComponent(activeOption.albumId)}&subject=${encodeURIComponent(activeOption.id)}&autogen=1`;
    window.location.assign(targetUrl);
  };

  const handleGenerateClick = async () => {
    if (!activeOption || !photoDataUrl) return;
    setPreparing(true);
    try {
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
      className="relative overflow-hidden border-b border-white/[0.06] bg-[#050507] pt-28 pb-20 sm:pt-36 lg:pt-40 lg:pb-24"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute left-1/2 top-0 h-[480px] w-[920px] -translate-x-1/2 opacity-45"
        style={{
          background:
            'radial-gradient(ellipse 60% 50% at 50% 0%, rgba(255,255,255,0.08), rgba(229,72,77,0.06) 46%, transparent 72%)',
        }}
      />

      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* Monumental minimalist headline — zero biscuit pills */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, ease: [0.22, 1, 0.36, 1] }}
          className="text-center"
        >
          <h1 className="mx-auto max-w-3xl font-[family-name:var(--font-sora)] text-[2.2rem] font-semibold leading-[1.05] tracking-[-0.045em] text-[#F5F5F7] sm:text-[3.3rem] lg:text-[3.9rem]">
            1 foto. 15 postagens em 2K
            <span className="text-[#E5484D]">.</span>
          </h1>

          <p className="mx-auto mt-5 max-w-2xl text-[15px] leading-[1.65] text-[#8E8E97] sm:text-[17px]">
            Escolha Pet, Bebê, Homem, Mulher ou seu Produto, veja sua{' '}
            <span className="text-[#F5F5F7]">1ª prévia real grátis</span> e libere o álbum completo por{' '}
            <span className="text-[#F5F5F7]">R$ 50 no Pix</span>.
          </p>
        </motion.div>

        {/* Sculptural Obsidian Glass Studio Dock */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.1, ease: [0.22, 1, 0.36, 1] }}
          className="mt-12 rounded-[26px] border border-white/[0.09] bg-gradient-to-b from-white/[0.035] to-white/[0.012] p-5 shadow-[0_32px_90px_-30px_rgba(0,0,0,0.92)] backdrop-blur-xl sm:p-7"
        >
          <div className="flex items-center justify-between gap-2 pb-5">
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] font-semibold text-[#E5484D]">01</span>
              <span className="text-sm font-medium text-[#F5F5F7] sm:text-[15px]">
                Escolha o tipo de álbum
              </span>
            </div>
            {activeOption && (
              <span className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
                <Check className="h-3 w-3" /> {activeOption.label}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-3 sm:grid-cols-5 sm:gap-3.5">
            {EXPRESS_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = selectedId === opt.id;
              const isFullRowMobile = opt.id === 'produto';
              return (
                <motion.button
                  key={opt.id}
                  type="button"
                  whileHover={{ y: -2 }}
                  whileTap={{ scale: 0.985 }}
                  transition={{ duration: 0.2 }}
                  onClick={() => handleSelectOption(opt)}
                  aria-pressed={isSelected}
                  className={`group relative flex flex-col overflow-hidden rounded-[18px] border text-left transition-colors duration-200 ${
                    isFullRowMobile ? 'col-span-2 sm:col-span-1' : ''
                  } ${
                    isSelected
                      ? 'border-white/55 bg-white/[0.07]'
                      : 'border-white/[0.08] bg-[#09090D] hover:border-white/25'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-950">
                    <img
                      src={opt.thumb}
                      alt={opt.label}
                      loading="eager"
                      className="h-full w-full object-cover transition-transform duration-500 ease-out group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />
                    {isSelected && (
                      <span className="absolute right-2.5 top-2.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#E5484D] text-white shadow-md">
                        <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-3">
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[#8E8E97] transition-colors group-hover:text-white" />
                      <strong className="text-xs font-medium text-[#F5F5F7] sm:text-[13px]">
                        {opt.label}
                      </strong>
                    </div>
                    <span className="mt-0.5 text-[11px] text-[#7A7A85]">{opt.subtitle}</span>
                  </div>
                </motion.button>
              );
            })}
          </div>

          {/* STEP 2 — Instant High-Quality Photo Upload */}
          {activeOption && (
            <motion.div
              ref={uploadStepRef}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
              className="mt-7 border-t border-white/[0.07] pt-6"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 pb-4">
                <div className="flex items-center gap-3">
                  <span className="font-mono text-[11px] font-semibold text-[#E5484D]">02</span>
                  <div>
                    <p className="text-sm font-medium text-[#F5F5F7] sm:text-[15px]">
                      Envie 1 foto nítida
                    </p>
                    <p className="text-xs text-[#7A7A85]">{activeOption.uploadHint}</p>
                  </div>
                </div>
                <span className="font-mono text-[11px] text-[#6E6E77]">JPG · PNG · WebP</span>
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
                  className="group flex w-full flex-col items-center justify-center gap-3 rounded-[20px] border border-dashed border-white/15 bg-white/[0.015] px-5 py-10 text-center transition-all duration-300 hover:border-white/35 hover:bg-white/[0.035]"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-full border border-white/12 bg-white/[0.04] text-[#F5F5F7] transition-transform duration-300 group-hover:scale-105">
                    {preparing ? (
                      <Loader2 className="h-5 w-5 animate-spin" />
                    ) : (
                      <Camera className="h-5 w-5" />
                    )}
                  </span>
                  <div>
                    <span className="block text-sm font-medium text-[#F5F5F7] sm:text-[15px]">
                      {preparing ? 'Preparando sua foto…' : 'Toque aqui para enviar sua foto'}
                    </span>
                    <span className="mt-1 block text-xs text-[#7A7A85]">
                      Celular ou computador · boa iluminação garante máxima fidelidade em 2K
                    </span>
                  </div>
                </button>
              ) : (
                <div
                  ref={generateStepRef}
                  className="flex flex-col gap-5 rounded-[20px] border border-white/[0.09] bg-[#08080C] p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5"
                >
                  <div className="flex items-center gap-4">
                    <img
                      src={photoDataUrl}
                      alt="Foto enviada"
                      className="h-20 w-20 shrink-0 rounded-2xl border border-white/12 object-cover"
                    />
                    <div>
                      <div className="inline-flex items-center gap-1.5 font-mono text-[11px] text-emerald-300">
                        <Check className="h-3.5 w-3.5" /> Foto pronta
                      </div>
                      <p className="mt-1 text-sm font-medium text-[#F5F5F7] sm:text-[15px]">
                        1ª prévia real grátis · {activeOption.label}
                      </p>
                      <p className="mt-1 text-xs text-[#8E8E97]">
                        Depois libere todas as <span className="text-[#F5F5F7]">15 postagens em 2K por R$ 50 no Pix</span> (R$ 3,33/foto · sem mensalidade)
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-2 inline-flex items-center gap-1 text-xs text-[#8E8E97] underline underline-offset-4 hover:text-white"
                      >
                        <RefreshCw className="h-3 w-3" /> Trocar imagem
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={preparing}
                    onClick={() => void handleGenerateClick()}
                    className="group inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#F5F5F7] px-7 py-3.5 text-[13.5px] font-semibold text-[#050507] transition-all duration-300 hover:bg-white hover:scale-[1.02] disabled:opacity-60 sm:w-auto sm:shrink-0"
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
                <p className="mt-2.5 text-xs font-medium text-red-400">{uploadError}</p>
              )}
            </motion.div>
          )}

          {/* Hairline minimalist trust footer */}
          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-white/[0.07] pt-4 text-[11.5px] text-[#7A7A85]">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
              <span className="inline-flex items-center gap-1.5 text-[#D4D4D8]">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> 1ª prévia grátis · R$ 50 no Pix (R$ 3,33/foto)
              </span>
              <span className="hidden sm:inline">·</span>
              <span>Sem mensalidade</span>
              <span className="hidden sm:inline">·</span>
              <span>Garantia de fidelidade</span>
            </div>
            <a
              href="#galeria"
              className="font-medium text-[#D4D4D8] underline underline-offset-4 transition-colors hover:text-white"
            >
              Escolher entre 24+ cenários ↓
            </a>
          </div>
        </motion.div>
      </div>

      {/* Fast Account Modal (WhatsApp or Email + Password only) */}
      <QuickAccountModal
        open={showAuthModal}
        source="album"
        albumLabel={activeOption ? `Álbum de Natal · ${activeOption.label} (15 fotos)` : 'Álbum de Natal (15 fotos)'}
        onClose={() => setShowAuthModal(false)}
        onSuccess={() => {
          setShowAuthModal(false);
          persistExpressDraftAndRedirect();
        }}
      />
    </section>
  );
}

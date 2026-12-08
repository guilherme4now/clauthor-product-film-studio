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
      className="relative overflow-hidden border-b border-white/[0.06] pt-24 pb-16 sm:pt-28 lg:pt-32 lg:pb-20"
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[420px] bg-[radial-gradient(ellipse_60%_50%_at_50%_0%,rgba(229,72,77,0.12),transparent_72%)]"
      />

      <div className="relative mx-auto max-w-5xl px-4 sm:px-6 lg:px-8">
        {/* Progress pill + clear direct headline */}
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.45 }}
          className="text-center"
        >
          <p className="inline-flex items-center gap-2 whitespace-nowrap rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-zinc-300 sm:text-[11px]">
            <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-[#E5484D]" aria-hidden="true" />
            Álbum de Natal · 15 fotos em HD
          </p>

          <h1 className="mx-auto mt-4 max-w-3xl font-[family-name:var(--font-sora)] text-[1.85rem] font-semibold leading-[1.12] tracking-[-0.035em] text-[#F5F5F7] sm:text-[2.75rem] lg:text-[3.1rem]">
            Crie álbum de Natal de Pet, Bebê, Homem, Mulher ou do seu Produto
          </h1>

          <p className="mx-auto mt-3 max-w-xl text-sm leading-relaxed text-zinc-400 sm:text-base">
            Escolha abaixo, envie 1 foto com boa qualidade e receba <strong className="text-white">15 imagens prontas</strong> em minutos.
          </p>
        </motion.div>

        {/* STEP 1 — Instant Category Picker */}
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, delay: 0.08 }}
          className="mt-7 rounded-3xl border border-white/10 bg-[#0B0B0F]/90 p-4 shadow-2xl sm:p-6"
        >
          <div className="flex items-center justify-between gap-2 pb-4">
            <div className="flex items-center gap-2.5">
              <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E5484D] text-xs font-bold text-white">
                1
              </span>
              <span className="text-sm font-semibold text-white sm:text-base">
                Escolha abaixo o tipo de álbum
              </span>
            </div>
            {activeOption && (
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2.5 py-1 text-[11px] font-semibold text-emerald-300">
                <Check className="h-3 w-3" /> {activeOption.label}
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5 sm:gap-3">
            {EXPRESS_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              const isSelected = selectedId === opt.id;
              const isFullRowMobile = opt.id === 'produto';
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => handleSelectOption(opt)}
                  aria-pressed={isSelected}
                  className={`group relative flex flex-col overflow-hidden rounded-2xl border text-left transition-all duration-200 ${
                    isFullRowMobile ? 'col-span-2 sm:col-span-1' : ''
                  } ${
                    isSelected
                      ? 'border-[#E5484D] bg-[#E5484D]/12 ring-2 ring-[#E5484D]/40'
                      : 'border-white/10 bg-white/[0.025] hover:border-white/30 hover:bg-white/[0.05]'
                  }`}
                >
                  <div className="relative aspect-[4/3] w-full overflow-hidden bg-zinc-900">
                    <img
                      src={opt.thumb}
                      alt={opt.label}
                      loading="eager"
                      className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />
                    {isSelected && (
                      <span className="absolute right-2 top-2 flex h-6 w-6 items-center justify-center rounded-full bg-[#E5484D] text-white shadow-md">
                        <Check className="h-3.5 w-3.5" />
                      </span>
                    )}
                  </div>
                  <div className="flex flex-1 flex-col justify-between p-2.5 sm:p-3">
                    <div className="flex items-center gap-1.5">
                      <Icon className="h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
                      <strong className="text-xs font-semibold text-white sm:text-sm">
                        {opt.label}
                      </strong>
                    </div>
                    <span className="mt-0.5 text-[11px] text-zinc-400">{opt.subtitle}</span>
                  </div>
                </button>
              );
            })}
          </div>

          {/* STEP 2 — Instant High-Quality Photo Upload */}
          {activeOption && (
            <div
              ref={uploadStepRef}
              className="mt-6 border-t border-white/10 pt-6"
            >
              <div className="flex items-center justify-between gap-2 pb-3">
                <div className="flex items-center gap-2.5">
                  <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#E5484D] text-xs font-bold text-white">
                    2
                  </span>
                  <div>
                    <p className="text-sm font-semibold text-white sm:text-base">
                      Me envie uma imagem com boa qualidade
                    </p>
                    <p className="text-xs text-zinc-400">{activeOption.uploadHint}</p>
                  </div>
                </div>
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
                  className="flex w-full flex-col items-center justify-center gap-3 rounded-2xl border-2 border-dashed border-white/20 bg-white/[0.025] px-5 py-8 text-center transition-all hover:border-[#E5484D]/70 hover:bg-[#E5484D]/[0.05]"
                >
                  <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E5484D]/15 text-[#E5484D]">
                    {preparing ? (
                      <Loader2 className="h-6 w-6 animate-spin" />
                    ) : (
                      <Camera className="h-6 w-6" />
                    )}
                  </span>
                  <div>
                    <span className="block text-sm font-semibold text-white sm:text-base">
                      {preparing ? 'Preparando sua foto...' : 'Toque aqui para enviar sua foto'}
                    </span>
                    <span className="mt-1 block text-xs text-zinc-400">
                      JPG, PNG ou WebP · Celular ou computador · Foto nítida = resultado perfeito
                    </span>
                  </div>
                </button>
              ) : (
                <div
                  ref={generateStepRef}
                  className="flex flex-col gap-4 rounded-2xl border border-emerald-500/30 bg-emerald-500/[0.06] p-4 sm:flex-row sm:items-center sm:justify-between"
                >
                  <div className="flex items-center gap-3.5">
                    <img
                      src={photoDataUrl}
                      alt="Foto enviada"
                      className="h-20 w-20 shrink-0 rounded-xl border border-white/15 object-cover shadow-lg"
                    />
                    <div>
                      <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
                        <Sparkles className="h-3.5 w-3.5" /> Foto recebida em alta qualidade!
                      </div>
                      <p className="mt-1 text-sm font-semibold text-white sm:text-base">
                        Veja sua <span className="text-[#ff6b70]">1ª prévia real grátis</span> do álbum de {activeOption.label}
                      </p>
                      <p className="mt-1 text-xs text-zinc-300">
                        Gostou da fidelidade? Libere todas as <strong className="text-white">15 postagens em 2K por R$ 50 no Pix</strong> (R$ 3,33/foto · sem mensalidade)
                      </p>
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        className="mt-1.5 inline-flex items-center gap-1 text-xs font-medium text-zinc-300 underline underline-offset-2 hover:text-white"
                      >
                        <RefreshCw className="h-3 w-3" /> Trocar imagem
                      </button>
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={preparing}
                    onClick={() => void handleGenerateClick()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-full bg-[#E5484D] px-6 py-3.5 text-sm font-bold text-white shadow-lg shadow-[#E5484D]/25 transition-all hover:-translate-y-0.5 hover:bg-[#d63d42] disabled:opacity-60 sm:w-auto sm:shrink-0"
                  >
                    {preparing ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Sparkles className="h-4 w-4" />
                    )}
                    Ver 1ª prévia grátis
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              )}

              {uploadError && (
                <p className="mt-2 text-xs font-medium text-red-400">{uploadError}</p>
              )}
            </div>
          )}

          {/* Subtle trust + social proof + fidelity guarantee footer inside card */}
          <div className="mt-5 border-t border-white/[0.07] pt-4">
            <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2 text-[11.5px] text-zinc-300">
              <span className="inline-flex items-center gap-1.5 font-medium text-white">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" /> 1ª prévia grátis · 15 postagens por R$ 50 no Pix
              </span>
              <span className="hidden text-zinc-600 sm:inline">·</span>
              <span>R$ 3,33/foto em 2K · Sem mensalidade</span>
              <span className="hidden text-zinc-600 sm:inline">·</span>
              <span className="text-emerald-300/90">Garantia: não ficou igualzinho? Refazemos grátis</span>
            </div>

            <div className="mt-3 flex flex-col items-center justify-between gap-2 rounded-xl border border-white/[0.06] bg-white/[0.025] px-3.5 py-2.5 text-[11px] text-zinc-400 sm:flex-row">
              <div className="flex items-center gap-2 text-zinc-200">
                <span className="font-semibold text-amber-400">★★★★★ 4,9/5</span>
                <span className="text-zinc-500">·</span>
                <span>+1.200 fotos geradas em 2K</span>
              </div>
              <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-center sm:justify-end">
                <span className="italic text-zinc-300">“Ficou igualzinho ao meu golden, valeu cada centavo!” — Camila R.</span>
                <span className="hidden text-zinc-600 md:inline">·</span>
                <a href="#galeria" className="font-medium text-zinc-200 underline underline-offset-2 hover:text-white">
                  Ver exemplos ↓
                </a>
              </div>
            </div>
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

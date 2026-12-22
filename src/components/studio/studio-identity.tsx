import { useEffect, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { getPublishedStudioAlbums } from '@/lib/studio/albums-catalog.functions';
import { requestPublicStudioCatalog } from '@/lib/studio/public-catalog-request';
import { selectPublicAlbumRoute } from '@/lib/studio/public-album-route';
import { getAlbumPresentationScenes } from '@/lib/studio/album-presentation';
import type { StudioAlbumScene } from '@/lib/studio/albums-catalog';
import { ArrowRight, Check } from 'lucide-react';
import { IconDirectorMark, IconIdentityMark } from '@/components/studio/studio-icons';
import { IDENTITY_POINTS, AGENT_ROSTER } from '@/lib/studio-content';
import { STUDIO_MARKETING_IMAGES } from '@/lib/studio/studio-surface';
import { useI18n } from '@/lib/i18n/provider';

export function StudioIdentity({ albumSlug }: { albumSlug?: string } = {}) {
  const { locale } = useI18n();
  const fetchPublished = useServerFn(getPublishedStudioAlbums);
  const [references, setReferences] = useState<StudioAlbumScene[]>([]);
  useEffect(() => {
    if (!albumSlug) return;
    let active = true;
    void requestPublicStudioCatalog(albumSlug, () => fetchPublished({ data: { surface: 'estudio', albumSlug } })).then(res => {
      if (active && res.ok) setReferences(getAlbumPresentationScenes(selectPublicAlbumRoute(res.albums, albumSlug)));
    }).catch(() => { /* no unrelated fallback on album routes */ });
    return () => { active = false; };
  }, [albumSlug, fetchPublished]);
  const [primary, ...rest] = albumSlug ? references : STUDIO_MARKETING_IMAGES;

  const copy =
    locale === 'en'
      ? {
          eyebrow: 'Visual fidelity',
          titleTop: 'The scene changes.',
          titleMuted: 'Your identity stays untouched.',
          desc: 'Every image uses your original photo as a strict reference for face, silhouette, label, or fur — with natural studio lighting and zero artificial look.',
        }
      : locale === 'es'
        ? {
            eyebrow: 'Fidelidad visual',
            titleTop: 'El escenario cambia.',
            titleMuted: 'Tu identidad permanece intacta.',
            desc: 'Cada entrega usa tu fotografía original como referencia estricta de rostro, etiqueta o pelaje — con iluminación natural de estudio y cero aspecto artificial.',
          }
        : {
            eyebrow: 'Fidelidade visual',
            titleTop: 'O cenário muda.',
            titleMuted: 'Sua identidade permanece intacta.',
            desc: 'Cada entrega usa a fotografia original como referência obrigatória de forma, cor, rótulo, rosto ou pelagem — com luz natural de estúdio e zero aspecto artificial.',
          };

  if (!primary) return null;

  return (
    <section className="relative border-t border-white/[0.06] px-5 py-20 sm:px-8 lg:py-24">
      <div className="mx-auto grid max-w-7xl items-center gap-12 lg:grid-cols-2 lg:gap-16">
        <div>
          <p className="flex items-center gap-2 text-[11px] font-medium uppercase tracking-[0.16em] text-zinc-400">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" aria-hidden="true" />
            {copy.eyebrow}
          </p>
          <h2 className="mt-3.5 font-[family-name:var(--font-sora)] text-[1.75rem] font-semibold leading-[1.12] tracking-[-0.03em] text-[#F5F5F7] sm:text-3xl lg:text-[2.35rem]">
            {copy.titleTop}
            <span className="block text-zinc-500">{copy.titleMuted}</span>
          </h2>
          <p className="mt-5 max-w-[52ch] text-[15px] leading-[1.68] text-zinc-400">
            {copy.desc}
          </p>

          <ul className="mt-8 grid gap-2.5 sm:grid-cols-2">
            {IDENTITY_POINTS.map((point) => (
              <li
                key={point}
                className="flex items-start gap-2.5 rounded-xl border border-white/[0.07] bg-white/[0.02] px-4 py-3 text-[13px] text-zinc-300"
              >
                <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-white" aria-hidden="true" />
                {point}
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-3xl border border-white/[0.08] bg-[#0E0E11] p-5 sm:p-6">
          <div className="grid grid-cols-[1fr_auto_1.35fr] items-center gap-3 sm:gap-5">
            <div className="flex aspect-[3/4] flex-col items-center justify-center rounded-2xl border border-dashed border-white/15 bg-white/[0.02] p-4 text-center">
              <span className="flex h-10 w-10 items-center justify-center rounded-xl border border-white/10 bg-white/[0.03] text-zinc-300">
                <IconIdentityMark size={18} strokeWidth={1.4} />
              </span>
              <p className="mt-3.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-zinc-200">Referência</p>
              <p className="mt-1 text-[11px] text-zinc-500">Foto original</p>
            </div>
            <div className="flex h-9 w-9 items-center justify-center rounded-full border border-white/15 bg-white text-[#070708]">
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="relative aspect-[3/4] overflow-hidden rounded-2xl border border-white/12 bg-[#111]">
              <img src={primary.src} alt={primary.alt} loading="lazy" className="h-full w-full object-cover" />
              <span className="absolute bottom-3 left-3 rounded-full border border-white/15 bg-[#070708]/80 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.14em] text-white backdrop-blur-md">
                Referência de estilo
              </span>
            </div>
          </div>

          <div className="mt-5 rounded-2xl border border-white/[0.07] bg-white/[0.02] p-4">
            <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-zinc-300">
              <IconDirectorMark size={14} strokeWidth={1.5} className="text-zinc-400" />
              Time responsável pela produção
            </div>
            <ul className="mt-3.5 grid gap-3 sm:grid-cols-2">
              {AGENT_ROSTER.map((agent) => (
                <li key={agent.name} className="text-xs">
                  <span className="font-medium text-white">{agent.name}</span>
                  <span className="mt-0.5 block text-zinc-500">{agent.role}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="mt-4 grid grid-cols-3 gap-3">
            {rest.slice(0, 3).map((item) => (
              <div key={item.id} className="overflow-hidden rounded-xl border border-white/[0.08]">
                <img src={item.src} alt={item.alt} loading="lazy" className="aspect-square h-full w-full object-cover" />
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}

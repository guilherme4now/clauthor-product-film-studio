import Image from '@/lib/next-compat/image';
import Link from '@/lib/next-compat/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useI18n } from '@/lib/i18n/provider';

export function StudioFinalCta() {
  const { locale } = useI18n();
  const copy =
    locale === 'en'
      ? {
          titleTop: 'Your studio album, ready in minutes.',
          titleMuted: 'With the real identity of your photo.',
          desc: 'Upload a photo of your product, portrait, couple, baby, or pet and generate 15 studio-grade posts.',
          primary: 'Create my album',
          secondary: 'Browse scenes',
        }
      : locale === 'es'
        ? {
            titleTop: 'Tu álbum de estudio, listo en minutos.',
            titleMuted: 'Con la identidad real de tu foto.',
            desc: 'Sube una foto de tu producto, retrato, pareja, bebé o mascota y genera 15 publicaciones de estudio.',
            primary: 'Crear mi álbum',
            secondary: 'Ver escenas',
          }
        : {
            titleTop: 'Seu álbum pronto em minutos.',
            titleMuted: 'Com a identidade real da sua foto.',
            desc: 'Envie a foto do seu produto, retrato, casal, bebê ou pet e gere 15 postagens com acabamento de estúdio.',
            primary: 'Criar meu álbum',
            secondary: 'Ver cenários',
          };

  return (
    <section className="relative overflow-hidden border-t border-white/[0.06] bg-[#09090B] px-5 py-20 sm:px-8 lg:py-24">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[320px] bg-[radial-gradient(ellipse_50%_60%_at_50%_0%,rgba(255,255,255,0.04),transparent_70%)]"
      />

      <div className="relative mx-auto max-w-2xl text-center">
        <Image
          src="/Logo_clauthor_em_preto_com_ponto_vermelho.png"
          alt="Clauthor"
          width={112}
          height={36}
          priority
          className="mx-auto h-7 w-auto brightness-0 invert"
        />
        <h2 className="mt-7 font-[family-name:var(--font-sora)] text-[1.85rem] font-semibold leading-[1.1] tracking-[-0.032em] text-[#F5F5F7] sm:text-4xl">
          {copy.titleTop}
          <span className="block text-zinc-500">{copy.titleMuted}</span>
        </h2>
        <p className="mx-auto mt-4 max-w-md text-[15px] leading-relaxed text-zinc-400">
          {copy.desc}
        </p>
        <div className="mt-8 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/space?view=studio&album=natal"
            className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-6 py-3 text-sm font-medium text-[#070708] transition-all duration-200 hover:-translate-y-px hover:bg-zinc-200"
          >
            {copy.primary}
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
          <a
            href="#galeria"
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-white/[0.02] px-6 py-3 text-sm font-medium text-zinc-200 transition-colors hover:border-white/30 hover:bg-white/[0.06] hover:text-white"
          >
            {copy.secondary}
            <ArrowUpRight className="h-4 w-4 opacity-60" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

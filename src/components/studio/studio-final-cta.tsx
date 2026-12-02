import Image from '@/lib/next-compat/image';
import Link from '@/lib/next-compat/link';
import { ArrowRight, ArrowUpRight } from 'lucide-react';

export function StudioFinalCta() {
  return (
    <section className="relative overflow-hidden border-t border-white/[0.06] bg-[#09090B] px-5 py-24 sm:px-8 lg:py-32">
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 h-[360px] bg-[radial-gradient(ellipse_50%_60%_at_50%_0%,rgba(255,255,255,0.045),transparent_70%)]"
      />

      <div className="relative mx-auto max-w-3xl text-center">
        <Image
          src="/Logo_clauthor_em_preto_com_ponto_vermelho.png"
          alt="Clauthor"
          width={120}
          height={40}
          priority
          className="mx-auto h-8 w-auto brightness-0 invert"
        />
        <h2 className="mt-8 font-[family-name:var(--font-sora)] text-3xl font-semibold leading-[1.08] tracking-[-0.035em] text-[#F5F5F7] sm:text-5xl">
          Seu Natal pronto em minutos.
          <span className="block text-zinc-500">Com a identidade real da sua foto.</span>
        </h2>
        <p className="mx-auto mt-5 max-w-lg text-[15px] leading-relaxed text-zinc-400 sm:text-base">
          Suba a foto do seu produto, da sua família ou do seu pet e gere seu álbum completo de Natal com acabamento de estúdio.
        </p>
        <div className="mt-9 flex flex-col items-center justify-center gap-3 sm:flex-row">
          <Link
            href="/space?view=studio&album=natal"
            className="group inline-flex items-center justify-center gap-2 rounded-full bg-white px-7 py-3.5 text-sm font-semibold text-[#070708] transition-all duration-200 hover:-translate-y-0.5 hover:bg-zinc-200"
          >
            Criar meu álbum de Natal
            <ArrowRight className="h-4 w-4 transition-transform duration-200 group-hover:translate-x-0.5" aria-hidden="true" />
          </Link>
          <a
            href="#galeria"
            className="inline-flex items-center justify-center gap-1.5 rounded-full border border-white/14 bg-white/[0.02] px-6 py-3.5 text-sm font-medium text-zinc-200 transition-colors hover:border-white/30 hover:bg-white/[0.06] hover:text-white"
          >
            Rever cenários
            <ArrowUpRight className="h-4 w-4 opacity-60" aria-hidden="true" />
          </a>
        </div>
      </div>
    </section>
  );
}

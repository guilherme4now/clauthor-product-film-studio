import Image from '@/lib/next-compat/image';
import { Album } from 'lucide-react';
import { ORDER_HREF } from '@/lib/studio-content';

export function StudioFinalCta() {
  return (
    <section className="relative overflow-hidden px-5 py-24 sm:px-8 lg:py-36">
      <div className="pointer-events-none absolute inset-0 grid grid-cols-4 gap-3 opacity-25 sm:grid-cols-6">
        {[
          '/images/gallery/a775fcb4-7a77-4015-9d31-31bc5e0532d6.png',
          '/images/christmas/Papai_Noel_Espiando_o_Saco_de_Presentes.png',
          '/images/gallery/Embalagem_Funko_Casal_Natalino.png',
          '/images/christmas/Confronto_Natalino_na_Floresta_Nevada.webp',
        ].map((src) => (
          <img key={src} src={src} alt="" aria-hidden="true" loading="lazy" className="h-full w-full object-cover blur-[2px]" />
        ))}
      </div>
      <div className="absolute inset-0 bg-[#0A0A0B]/85" />
      <div className="absolute left-1/2 top-1/2 h-[500px] w-[700px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-gradient-to-r from-[#E5484D]/30 via-[#DC2626]/25 to-[#E5484D]/15 blur-[140px]" />

      <div className="relative mx-auto max-w-3xl text-center">
        <Image
          src="/Logo_clauthor_em_preto_com_ponto_vermelho.png"
          alt="Clauthor"
          width={140}
          height={48}
          priority
          className="mx-auto h-10 w-auto brightness-0 invert"
        />
        <h2 className="mt-8 font-[family-name:var(--font-sora)] text-4xl font-semibold leading-[1.1] tracking-tight text-white sm:text-5xl lg:text-6xl">
          Você já é único. Seu álbum também pode ser.
        </h2>
        <p className="mx-auto mt-6 max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg">
          Envie uma foto e deixe os agentes de IA montarem um álbum completo de imagens com a sua identidade.
        </p>
        <a
          href={ORDER_HREF}
          className="mt-10 inline-flex items-center justify-center gap-2 rounded-full bg-gradient-to-r from-[#E5484D] to-[#DC2626] px-10 py-5 text-base font-semibold tracking-wide text-white shadow-[0_18px_50px_-12px_rgba(229,72,77,0.9)] transition-all duration-300 hover:-translate-y-1 hover:shadow-[0_24px_60px_-10px_rgba(220,38,38,0.85)] active:translate-y-0"
        >
          <Album className="h-5 w-5" aria-hidden="true" />
          QUERO MEU ÁLBUM
        </a>
      </div>
    </section>
  );
}

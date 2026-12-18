import { ArrowRight, Check, ImagePlus, LayoutGrid, Download, Play } from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { localizedPath } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';

const COPY = {
  'pt-BR': {
    title: 'Crie mais. Sem complicação',
    subtitle: 'Fotos de estúdio e vídeos com sua própria influencer de IA. Escolha o que quer criar, envie sua referência e deixe o Clauthor cuidar do resto.',
    choose: 'O que você quer criar?',
    album: 'Álbum de Natal',
    albumDesc: 'Transforme uma foto em um ensaio de Natal. Experimente a primeira prévia grátis.',
    albumCta: 'Criar meu álbum',
    influencer: 'Influencer IA',
    influencerDesc: 'Crie uma personagem virtual para apresentar seus produtos em vídeos.',
    influencerCta: 'Conhecer Influencer IA',
    example: 'Exemplo de cena',
    illustration: 'Prévia ilustrativa',
    other: 'Ver outras soluções',
    stepsTitle: 'Do seu jeito, em três passos.',
    steps: [
      ['Escolha o estilo', 'Diga o que quer criar com poucos cliques.'],
      ['Envie sua referência', 'Use uma foto ou a imagem do seu produto.'],
      ['Revise e baixe', 'Confira o resultado antes de finalizar.'],
    ],
    teamTitle: 'Seu time criativo, em um só lugar.',
    teamDesc: 'Você escolhe o resultado. O Clauthor organiza o trabalho para você.',
    trust: 'Você decide antes de finalizar.',
  },
  en: {
    title: 'Create more. Keep it simple',
    subtitle: 'Studio photos and videos with your own AI influencer. Choose what to create, upload a reference, and let Clauthor help with the rest.',
    choose: 'What would you like to create?',
    album: 'Christmas album',
    albumDesc: 'Turn a photo into a Christmas photo shoot. Try your first preview free.',
    albumCta: 'Create my album',
    influencer: 'AI influencer',
    influencerDesc: 'Create a virtual character to present your products in videos.',
    influencerCta: 'Explore AI influencer',
    example: 'Example scene',
    illustration: 'Illustrative preview',
    other: 'Explore other solutions',
    stepsTitle: 'Your way, in three steps.',
    steps: [
      ['Choose a style', 'Pick what to create in a few clicks.'],
      ['Upload a reference', 'Use a photo or an image of your product.'],
      ['Review and download', 'Check your result before finishing.'],
    ],
    teamTitle: 'Your creative team in one place.',
    teamDesc: 'You choose the result. Clauthor organizes the work for you.',
    trust: 'You decide before finishing.',
  },
  es: {
    title: 'Crea más. Sin complicaciones',
    subtitle: 'Fotos de estudio y videos con tu propia influencer de IA. Elige qué crear, sube una referencia y deja que Clauthor te ayude con el resto.',
    choose: '¿Qué quieres crear?',
    album: 'Álbum de Navidad',
    albumDesc: 'Convierte una foto en una sesión navideña. Prueba tu primera vista previa gratis.',
    albumCta: 'Crear mi álbum',
    influencer: 'Influencer IA',
    influencerDesc: 'Crea un personaje virtual para presentar tus productos en videos.',
    influencerCta: 'Conocer Influencer IA',
    example: 'Ejemplo de escena',
    illustration: 'Vista previa ilustrativa',
    other: 'Ver otras soluciones',
    stepsTitle: 'A tu manera, en tres pasos.',
    steps: [
      ['Elige el estilo', 'Selecciona qué crear en pocos clics.'],
      ['Sube una referencia', 'Usa una foto o una imagen de tu producto.'],
      ['Revisa y descarga', 'Comprueba el resultado antes de finalizar.'],
    ],
    teamTitle: 'Tu equipo creativo en un solo lugar.',
    teamDesc: 'Tú eliges el resultado. Clauthor organiza el trabajo para ti.',
    trust: 'Tú decides antes de finalizar.',
  },
} as const;

const STEP_ICONS = [LayoutGrid, ImagePlus, Download] as const;

export function LaunchHome() {
  const { locale } = useI18n();
  const c = COPY[locale];
  const studioHref = localizedPath(locale, '/estudio');
  const cards = [
    {
      title: c.album, description: c.albumDesc, action: c.albumCta, href: studioHref,
      image: '/images/christmas/natal-mulher-bola-gigante-casaco.jpg', label: c.example,
      icon: ImagePlus, position: 'object-center',
    },
    {
      title: c.influencer, description: c.influencerDesc, action: c.influencerCta, href: '/time-de-influencer-ia',
      image: '/images/influencer/influencer-destaque.png',
      label: c.illustration, icon: Play, position: 'object-top',
    },
  ];
  return (
    <>
      <section className="bg-[#FAF9F6] px-5 pb-10 pt-10 text-[#111111] sm:px-8 sm:pb-14 sm:pt-16">
        <div className="mx-auto max-w-6xl">
          <div className="mx-auto max-w-3xl text-center">
            <h1 className="font-[family-name:var(--font-sora)] text-[2.25rem] font-semibold leading-[1.08] tracking-[-0.045em] sm:text-[3.5rem] lg:text-[4rem]">
              {c.title}<span className="text-[#E5484D]">.</span>
            </h1>
            <p className="mx-auto mt-4 max-w-[58ch] text-base leading-relaxed text-[#52525B] sm:text-lg">{c.subtitle}</p>
          </div>
          <div id="solucoes-hoje" className="mt-8 scroll-mt-24 sm:mt-10">
            <h2 className="mb-4 text-center text-sm font-semibold text-[#52525B]">{c.choose}</h2>
            <div className="grid gap-4 sm:grid-cols-2 sm:gap-5">
              {cards.map((card, index) => (
                <Link key={card.href} href={card.href} className="group flex min-w-0 flex-col overflow-hidden rounded-[22px] border border-[#E7E5DF] bg-white text-[#111111] shadow-sm transition-shadow hover:shadow-lg focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#111111]">
                  <div className="relative aspect-[16/9] overflow-hidden bg-[#141416] sm:aspect-[2/1]">
                    <img src={card.image} alt={card.title + ' — ' + card.label} width={640} height={360} loading={index === 0 ? 'eager' : 'lazy'} decoding="async" className={`h-full w-full object-cover ${card.position}`} />
                    <span className="absolute bottom-3 left-3 rounded-full bg-black/75 px-3 py-1.5 text-[11px] font-medium text-white">{card.label}</span>
                  </div>
                  <div className="flex flex-1 flex-col p-5 sm:p-6">
                    <h3 className="flex items-center gap-2 font-[family-name:var(--font-sora)] text-xl font-semibold tracking-tight sm:text-2xl"><card.icon size={20} aria-hidden="true" className="shrink-0 text-[#C52F36]" />{card.title}</h3>
                    <p className="mt-2 flex-1 text-sm leading-relaxed text-[#52525B] sm:text-base">{card.description}</p>
                    <span className="mt-5 flex min-h-12 items-center justify-between gap-3 rounded-xl bg-[#111111] px-4 py-3 text-sm font-semibold text-white group-hover:bg-[#27272A]">
                      {card.action}<ArrowRight size={18} aria-hidden="true" className="shrink-0" />
                    </span>
                  </div>
                </Link>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-sm">
              <span className="inline-flex items-center gap-2 text-[#52525B]"><Check size={16} aria-hidden="true" className="text-[#15803D]" />{c.trust}</span>
              <Link href="/solucoes" className="inline-flex min-h-11 items-center gap-2 font-semibold text-[#111111] underline-offset-4 hover:underline focus-visible:underline">{c.other}<ArrowRight size={15} aria-hidden="true" /></Link>
            </div>
          </div>
        </div>
      </section>
      <section className="border-t border-[#E7E5DF] bg-white px-5 py-12 text-[#111111] sm:px-8 sm:py-16">
        <div className="mx-auto max-w-6xl">
          <h2 className="text-center font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-tight sm:text-3xl">{c.stepsTitle}</h2>
          <ol className="mt-7 grid gap-4 sm:grid-cols-3">
            {c.steps.map(([title, description], index) => {
              const Icon = STEP_ICONS[index]!;
              return <li key={title} className="flex gap-3 rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-5 sm:flex-col">
                <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-[#E7E5DF] bg-white"><Icon size={21} aria-hidden="true" /></span>
                <div><h3 className="font-semibold">{title}</h3><p className="mt-1 text-sm leading-relaxed text-[#52525B]">{description}</p></div>
              </li>;
            })}
          </ol>
          <div className="mt-8 flex flex-col items-center gap-5 overflow-hidden rounded-[22px] border border-[#E7E5DF] bg-[#08080A] p-6 text-white sm:flex-row sm:p-8">
            <div className="flex-1">
              <h2 className="font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-tight">{c.teamTitle}</h2>
              <p className="mt-2 text-sm leading-relaxed text-white/75">{c.teamDesc}</p>
            </div>
            <img src="/images/clauthor-hero-squad.webp" alt="" width={1024} height={574} loading="lazy" decoding="async" className="h-auto w-full max-w-[360px] object-contain sm:w-1/2" />
          </div>
        </div>
      </section>
    </>
  );
}

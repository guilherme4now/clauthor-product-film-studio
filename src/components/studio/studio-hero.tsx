
import { motion } from 'framer-motion';
import { ArrowRight, Play, Bot, Album, Sparkles } from 'lucide-react';
import { ORDER_HREF, TRUST_ITEMS } from '@/lib/studio-content';

const FLOATING_SHOTS = [
  {
    src: '/__l5e/assets-v1/3603bea3-36aa-4707-bb14-f962227a299a/serum_bengala_natal.webp',
    alt: 'Frasco de sérum de vitamina C em um cenário natalino criado por agentes de IA',
    label: 'Produto',
    className: 'left-[2%] top-[6%] w-[52%] rotate-[-4deg] sm:w-[46%]',
    delay: 0.2,
    float: 12,
  },
  {
    src: '/__l5e/assets-v1/a7985a01-2bd0-463f-bd12-4cd182523e75/lata_bandeja_prateada.webp',
    alt: 'Lata vermelha com o rótulo "Sua marca aqui" em uma campanha de Natal criada por agentes de IA',
    label: 'Campanha',
    className: 'right-[0%] top-[0%] w-[40%] rotate-[3deg] sm:w-[36%]',
    delay: 0.35,
    float: 16,
  },
  {
    src: '/__l5e/assets-v1/175ae3d7-39d1-4394-aa22-b18e90a0a5d7/creme_rooftop_neve.webp',
    alt: 'Produto de beleza em um cenário cinematográfico com neve criado por agentes de IA',
    label: 'Cinematográfico',
    className: 'bottom-[2%] right-[6%] w-[46%] rotate-[2deg] sm:w-[42%]',
    delay: 0.5,
    float: 10,
  },
  {
    src: '/__l5e/assets-v1/b3dae61c-f6ce-403b-9918-c35affb0480f/hidratante_gorro_cachecol.webp',
    alt: 'Hidratante em um cenário natalino com cachecol de tricô criado por agentes de IA',
    label: 'Lifestyle',
    className: 'bottom-[4%] left-[10%] w-[34%] rotate-[-6deg] sm:w-[30%]',
    delay: 0.65,
    float: 14,
  },
];

const AGENT_PILLS = [
  { icon: Bot, label: 'Diretor de arte', delay: 0.8 },
  { icon: Sparkles, label: 'Fotógrafo IA', delay: 1.0 },
  { icon: Album, label: 'Editor visual', delay: 1.2 },
];

export function StudioHero() {
  return (
    <section id="topo" className="relative overflow-hidden pt-28 sm:pt-32 lg:pt-36">
      <div className="pointer-events-none absolute inset-0">
        <div className="absolute -left-40 top-10 h-[480px] w-[480px] rounded-full bg-[#E5484D]/20 blur-[120px]" />
        <div className="absolute right-[-120px] top-32 h-[520px] w-[520px] rounded-full bg-[#7C1D1F]/25 blur-[140px]" />
        <div className="absolute bottom-[-160px] left-1/3 h-[420px] w-[420px] rounded-full bg-[#E5484D]/10 blur-[120px]" />
      </div>

      <div className="relative mx-auto grid max-w-7xl items-center gap-14 px-5 pb-20 sm:px-8 lg:grid-cols-2 lg:gap-10 lg:pb-28">
        <div>
          <motion.p
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6 }}
            className="inline-flex items-center gap-2 rounded-full border border-[#E5484D]/30 bg-[#E5484D]/10 px-4 py-1.5 text-xs font-medium tracking-wide text-[#FCA5A5] backdrop-blur-md"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D] shadow-[0_0_10px_#E5484D]" />
            Seus agentes de IA criam seu álbum de imagens
          </motion.p>

          <motion.h1
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.1 }}
            className="mt-6 font-[family-name:var(--font-sora)] text-4xl font-semibold leading-[1.12] tracking-tight text-white sm:text-5xl lg:text-6xl"
          >
            Uma foto.{' '}
            <span className="bg-gradient-to-r from-[#E5484D] via-[#F87171] to-[#FCA5A5] bg-clip-text text-transparent">
              Uma campanha inteira.
            </span>{' '}
            Feita por agentes.
          </motion.h1>

          <motion.p
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.25 }}
            className="mt-6 max-w-xl text-base leading-relaxed text-zinc-300 sm:text-lg"
          >
            Coloque seu produto, seu filho ou seu cachorro. Com um clique, nossos agentes de inteligência artificial
            transformam sua referência em uma imagem incrível — com cenário, direção de arte e acabamento profissional.
          </motion.p>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.4 }}
            className="mt-8 flex flex-wrap gap-3"
          >
            {AGENT_PILLS.map((agent) => (
              <span
                key={agent.label}
                className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/[0.04] px-4 py-2 text-sm text-zinc-200"
              >
                <agent.icon className="h-4 w-4 text-[#E5484D]" aria-hidden="true" />
                {agent.label}
              </span>
            ))}
          </motion.div>

          <motion.div
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.8, delay: 0.5 }}
            className="mt-10 flex flex-col gap-3 sm:flex-row sm:items-center"
          >
            <a
              href={ORDER_HREF}
              className="group relative inline-flex items-center justify-center gap-2 overflow-hidden rounded-full bg-gradient-to-r from-[#E5484D] to-[#DC2626] px-7 py-4 text-sm font-semibold tracking-wide text-white shadow-[0_12px_40px_-12px_rgba(229,72,77,0.9)] transition-all duration-300 hover:-translate-y-0.5 hover:shadow-[0_18px_50px_-10px_rgba(220,38,38,0.8)] active:translate-y-0"
            >
              QUERO MEU ÁLBUM DE IMAGENS
              <ArrowRight className="h-4 w-4 transition-transform duration-300 group-hover:translate-x-1" aria-hidden="true" />
            </a>
            <a
              href="#galeria"
              className="inline-flex items-center justify-center gap-2 rounded-full border border-white/20 bg-white/[0.04] px-7 py-4 text-sm font-semibold tracking-wide text-white backdrop-blur-md transition-colors duration-300 hover:border-white/40 hover:bg-white/10"
            >
              <Play className="h-3.5 w-3.5 fill-white" aria-hidden="true" />
              VER RESULTADOS
            </a>
          </motion.div>

          <motion.ul
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.8, delay: 0.65 }}
            className="mt-10 flex flex-wrap gap-x-6 gap-y-3 border-t border-white/10 pt-6"
          >
            {TRUST_ITEMS.map((item) => (
              <li key={item.label} className="flex items-center gap-2 text-sm text-zinc-400">
                <item.icon className="h-4 w-4 text-[#E5484D]" aria-hidden="true" />
                {item.label}
              </li>
            ))}
          </motion.ul>
        </div>

        <div className="relative mx-auto aspect-[4/5] w-full max-w-[560px]">
          <div className="absolute inset-[12%] rounded-[40px] bg-gradient-to-br from-[#E5484D]/25 via-[#7C1D1F]/20 to-[#E5484D]/10 blur-3xl" />

          {FLOATING_SHOTS.map((shot) => (
            <motion.figure
              key={shot.src}
              initial={{ opacity: 0, scale: 0.92, y: 40 }}
              animate={{ opacity: 1, scale: 1, y: [0, -shot.float, 0] }}
              transition={{
                opacity: { duration: 0.8, delay: shot.delay },
                scale: { duration: 0.8, delay: shot.delay },
                y: { duration: 6 + shot.delay * 4, repeat: Infinity, ease: 'easeInOut', delay: shot.delay },
              }}
              className={`group absolute overflow-hidden rounded-2xl border border-white/15 bg-[#111] shadow-[0_30px_60px_-20px_rgba(0,0,0,0.8)] transition-[border-color,box-shadow] duration-500 hover:z-10 hover:border-[#E5484D]/50 hover:shadow-[0_0_50px_-10px_rgba(229,72,77,0.7)] ${shot.className}`}
            >
              <img
                src={shot.src}
                alt={shot.alt}
                loading="eager"
                className="h-auto w-full object-cover transition-transform duration-700 group-hover:scale-105"
              />
              <figcaption className="absolute bottom-3 left-3 rounded-full border border-white/20 bg-black/50 px-3 py-1 text-[11px] font-medium tracking-wide text-white backdrop-blur-md">
                {shot.label}
              </figcaption>
            </motion.figure>
          ))}

          <motion.div
            initial={{ opacity: 0, scale: 0.8 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.6, delay: 0.9 }}
            className="absolute left-1/2 top-1/2 z-20 -translate-x-1/2 -translate-y-1/2"
          >
            <div className="flex items-center gap-2 rounded-full border border-[#E5484D]/40 bg-[#0A0A0B]/90 px-5 py-2.5 backdrop-blur-xl shadow-[0_0_30px_-4px_rgba(229,72,77,0.6)]">
              <Bot className="h-5 w-5 text-[#E5484D]" aria-hidden="true" />
              <span className="text-sm font-semibold text-white">Imagem pronta com um clique</span>
            </div>
          </motion.div>
        </div>
      </div>
    </section>
  );
}

import { ALBUM_LAUNCH_ONLY } from '@/lib/billing/album-only-access';
import { useEffect, useRef, useState } from 'react';
import {
  AnimatePresence,
  motion,
  useMotionValueEvent,
  useReducedMotion,
  useScroll,
} from 'framer-motion';
import { ArrowRight, ArrowUpRight, Check, Play, Sparkles } from 'lucide-react';
import Link from '@/lib/next-compat/link';
import { useRouter } from '@/lib/next-compat/navigation';
import { SOLUTIONS_CATALOG } from '@/lib/solutions/solutions-catalog';
import { localizedPath } from '@/lib/i18n/config';
import { useI18n } from '@/lib/i18n/provider';
import { ClayParallaxFrame, ClayReveal, ClayScrollTrack } from './clay-motion';
import { SINGLE_ALBUM_OFFER } from '@/lib/billing/pricing-catalog';

const soonLabel = (locale: string) => locale === 'en' ? 'Coming soon' : locale === 'es' ? 'Próximamente' : 'Em breve';
const EASE_CLAY: [number, number, number, number] = [0.22, 1, 0.36, 1];

const SCROLL_RIBBON_TOP = [
  { tag: 'Estúdio', title: '15 fotos comerciais em 2 min', img: '/brand-references/bottle-thermal-3d.jpg', href: '/estudio' },
  { tag: 'Propostas', title: 'Contrato + assinatura cursiva + Pix 0%', img: '/brand-references/business-card-3d.jpg', href: '/propostas' },
  { tag: 'Brand', title: 'Identidade visual para sua marca', img: '/brand-references/mug-3d.jpg', href: '/space?view=brand-launch' },
  { tag: 'Criativos', title: 'Embalagens & campanhas prontas', img: '/brand-references/packaging-box-3d.jpg', href: '/estudio' },
  { tag: 'Conteúdo', title: '30 dias de Reels e legendas', img: '/images/influencer/influencer-destaque.png', href: '/solucoes' },
];

const SCROLL_RIBBON_PILLS = [
  '1ª prévia grátis',
  'Pix direto 0% taxa',
  'Assinatura cursiva + rubrica + SHA-256',
  '7 templates de proposta comercial',
  'Aprovação humana antes de enviar',
  'Calendário editorial de 30 dias',
  'WhatsApp & E-mail em 1 clique',
  'Sem mensalidade no Estúdio',
];

const CLAY_PROMPT_PRESETS = [
  { label: 'Criar 15 fotos de estúdio do meu produto', href: '/estudio' },
  { label: 'Gerar proposta + contrato com Pix direto', href: '/propostas' },
  { label: 'Planejar 30 dias de conteúdo para Instagram', href: '/solucoes' },
  { label: 'Abrir meu time de IA agora', href: '/space' },
];

const CLAY_PRODUCT_TABS = [
  {
    id: 'estudio',
    label: 'Estúdio',
    eyebrow: 'FOTOGRAFIA COMERCIAL COM IA',
    title: 'Transforme 1 foto do celular em 15 fotos de estúdio.',
    desc: 'Fidelidade absoluta ao seu produto real. Teste a 1ª prévia gratuitamente e desbloqueie o álbum completo pronto para vender.',
    href: '/estudio',
    cta: 'Abrir Estúdio',
    metrics: [
      '1ª prévia grátis',
      `${SINGLE_ALBUM_OFFER.postsCount} fotos de estúdio`,
      `Pix R$ ${SINGLE_ALBUM_OFFER.priceBrl} sem mensalidade`,
    ],
    kind: 'studio' as const,
  },
  {
    id: 'propostas',
    label: 'Propostas & Contratos',
    eyebrow: 'FECHAMENTO COMERCIAL EM 1 CLIQUE',
    title: 'Crie propostas, envie no WhatsApp e receba Pix direto após assinatura.',
    desc: 'IA redige proposta + 6 cláusulas jurídicas, 7 templates visuais, assinatura cursiva com rubrica, SHA-256 e QR Code Pix direto na sua conta (0% taxa).',
    href: '/propostas',
    cta: 'Criar proposta agora',
    metrics: ['7 templates visuais', 'Assinatura cursiva + SHA-256', 'Pix direto 0% taxa'],
    kind: 'proposal' as const,
  },
  {
    id: 'conteudo',
    label: 'Conteúdo 30 Dias',
    eyebrow: 'MARKETING & CALENDÁRIO EDITORIAL',
    title: 'Calendário de 4 semanas, roteiros de Reels e legendas no tom da sua marca.',
    desc: 'Sem prompts genéricos: o sistema aprende seu negócio uma vez e entrega peças prontas com sua aprovação antes de publicar.',
    href: '/solucoes',
    cta: 'Explorar soluções',
    metrics: ['30 dias estruturados', 'Tom de voz da marca', 'Aprovação humana'],
    kind: 'calendar' as const,
  },
  {
    id: 'workspace',
    label: 'Time de Agentes',
    eyebrow: 'ORQUESTRAÇÃO EM TEMPO REAL',
    title: 'Coordene agentes especialistas em um só painel com histórico auditável.',
    desc: 'Do briefing ao artefato final: veja cada etapa, edite qualquer entrega, pause em 1 clique e exporte tudo livremente.',
    href: '/space',
    cta: 'Entrar no painel',
    metrics: ['Controle humano total', 'Histórico versionado', 'Exportação livre'],
    kind: 'workspace' as const,
  },
];

const DEMO_STAGES = [
  {
    id: 'briefing',
    num: '01',
    label: 'Briefing recebido',
    tag: 'Estruturado',
    title: 'Objetivo, público, canal e prazo organizados em campos editáveis.',
    docName: 'briefing-estruturado.md',
    lines: [
      { k: 'Objetivo', v: 'Atrair agendamentos particulares no WhatsApp' },
      { k: 'Canal', v: 'Instagram (Reels, Feed e Stories) + WhatsApp' },
      { k: 'Restrição', v: 'Sem promessas exageradas ou dados inventados' },
    ],
  },
  {
    id: 'plano',
    num: '02',
    label: 'Plano criado',
    tag: 'Antes de executar',
    title: 'Etapas, entregáveis e ações sensíveis visíveis antes de gastar qualquer recurso.',
    docName: 'plano-de-execucao.md',
    lines: [
      { k: 'Etapas', v: 'Contexto → Calendário 30 dias → Roteiros → Revisão → Aprovação' },
      { k: 'Aprovação', v: 'Obrigatória antes de agendar ou enviar externamente' },
      { k: 'Prazo', v: '8 a 15 minutos até a primeira entrega revisada' },
    ],
  },
  {
    id: 'contexto',
    num: '03',
    label: 'Contexto analisado',
    tag: 'Fontes reais',
    title: 'Memória da empresa, tom de voz e palavras proibidas carregadas com rastreabilidade.',
    docName: 'fontes-verificadas.json',
    lines: [
      { k: 'Empresa', v: 'Memória fixa cadastrada em /contexto' },
      { k: 'Tom de voz', v: 'Direto, confiável, brasileiro e sem jargão' },
      { k: 'Segurança', v: 'Credenciais isoladas — nunca expostas aos agentes' },
    ],
  },
  {
    id: 'producao',
    num: '04',
    label: 'Conteúdo produzido',
    tag: 'Em produção',
    title: 'Calendário de 4 semanas, roteiros cena a cena e legendas prontas para copiar.',
    docName: 'calendario-30-dias-v1.md',
    lines: [
      { k: 'Dia 01 · Reels', v: 'Gancho de 3s + roteiro prático + CTA direto para WhatsApp' },
      { k: 'Dia 03 · Carrossel', v: '5 sinais claros para ajudar o cliente a decidir' },
      { k: 'Dia 07 · Post', v: 'Guia transparente de atendimento e avaliação' },
    ],
  },
  {
    id: 'revisao',
    num: '05',
    label: 'Revisão concluída',
    tag: 'Validado',
    title: 'Checagem automática de clareza, diretrizes da marca e leitura no celular.',
    docName: 'revisao-qualidade.log',
    lines: [
      { k: 'Conformidade', v: 'Nenhuma palavra proibida ou afirmação sem fonte' },
      { k: 'Clareza', v: 'CTAs revisados para encaminhar conversa no WhatsApp' },
      { k: 'Status', v: 'Liberado para fila de aprovação humana' },
    ],
  },
  {
    id: 'aprovacao',
    num: '06',
    label: 'Aguardando aprovação',
    tag: 'Decisão humana',
    title: 'Nenhuma ação externa acontece sem sua autorização explícita.',
    docName: 'approval-card-semana-1',
    lines: [
      { k: 'Ação exata', v: 'Liberar lote Semana 1 (4 posts + 2 roteiros de Reels)' },
      { k: 'Destino', v: 'Fila de agendamento / pacote exportável' },
      { k: 'Decisão', v: 'Aprovar · Editar conteúdo · Recusar com motivo' },
    ],
  },
  {
    id: 'entrega',
    num: '07',
    label: 'Entrega pronta',
    tag: 'Pronto',
    title: 'Artefatos versionados prontos para editar, exportar e auditar.',
    docName: 'pacote-final-v1.md',
    lines: [
      { k: 'Artefato 01', v: 'Calendário Editorial de 30 Dias (v1 · exportável)' },
      { k: 'Artefato 02', v: 'Roteiros de Reels e Legendas (v1 · aprovado)' },
      { k: 'Auditoria', v: 'Responsável, data e fonte gravados no histórico' },
    ],
  },
];

const GOVERNANCE_SPECS = [
  {
    num: '01',
    title: 'Aprovação antes de agir',
    desc: 'Publicar conteúdo, enviar mensagens no WhatsApp ou alterar preços só acontece após sua autorização explícita.',
  },
  {
    num: '02',
    title: 'Histórico completo',
    desc: 'Cada etapa registra o que foi feito, quando ocorreu, qual sistema executou e qual foi o resultado.',
  },
  {
    num: '03',
    title: 'Fontes sempre visíveis',
    desc: 'Saiba exatamente em qual briefing, regra da empresa ou documento cada entregável se baseou.',
  },
  {
    num: '04',
    title: 'Permissões separadas',
    desc: 'Agente propõe, sistema valida, você autoriza e o conector executa. Credenciais nunca ficam expostas.',
  },
  {
    num: '05',
    title: 'Pause ou cancele em 1 clique',
    desc: 'Controle operacional contínuo para pausar, editar, recusar ou encerrar qualquer execução na hora.',
  },
  {
    num: '06',
    title: 'Exportação livre',
    desc: 'Seus documentos, calendários, scripts e relatórios ficam versionados e prontos para levar para onde quiser.',
  },
];

export function OutcomeHero() {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const router = useRouter();
  const [promptInput, setPromptInput] = useState('');

  const studioHref = localizedPath(locale, '/estudio');

  const copy =
    locale === 'en'
      ? {
          eyebrow: 'Zero prompts · Ready-made solutions · Pure results',
          title: 'Stop writing prompts. Get it done',
          subtitlePre: 'No complex AI tools to learn. Pick a ready-made solution and walk away with ',
          subtitleStrong1: '15 studio posts from 1 photo',
          subtitleMid: ', ',
          subtitleStrong2: 'signable proposals',
          subtitleAnd: ', and ',
          subtitleStrong3: '30 days of content',
          subtitleEnd: ' — ready to publish in minutes.',
          primaryCta: 'Explore ready solutions',
          secondaryCta: 'Try Studio free',
          placeholder: 'What result do you want today? e.g. 15 posts, commercial proposal...',
          submit: 'Get result',
          presets: [
            { label: 'Turn 1 photo into 15 ready posts', href: studioHref },
            { label: 'Close a client with proposal + contract', href: '/propostas' },
            { label: 'Get 30 days of Instagram content done', href: '/solucoes' },
            { label: 'Open my AI workspace now', href: '/space' },
          ],
          ribbonCards: [
            { tag: 'Ready Posts', title: '15 commercial photos in 2 min', img: '/brand-references/bottle-thermal-3d.jpg', href: studioHref },
            { tag: 'Proposals', title: 'Contract + signature + direct Pix', img: '/brand-references/business-card-3d.jpg', href: '/propostas' },
            { tag: 'Brand', title: 'Visual identity for your business', img: '/brand-references/mug-3d.jpg', href: '/space?view=brand-launch' },
            { tag: 'Campaigns', title: 'Ready-to-launch creative packs', img: '/brand-references/packaging-box-3d.jpg', href: studioHref },
            { tag: 'Content', title: '30 days of Reels & captions', img: '/images/influencer/influencer-destaque.png', href: '/solucoes' },
          ],
          pills: [
            'Zero prompts required',
            '1st preview free',
            'Direct Pix 0% fee',
            'Signature + SHA-256 audit',
            'Human approval before publishing',
            '30-day editorial calendar',
            '1-click WhatsApp & Email',
            'No subscription in Studio',
          ],
        }
      : locale === 'es'
        ? {
            eyebrow: 'Sin prompts · Soluciones listas · Solo resultados',
            title: 'Deja de escribir prompts. Recíbelo listo',
            subtitlePre: 'No necesitas aprender herramientas de IA. Elige una solución lista y obtén ',
            subtitleStrong1: '15 publicaciones de estudio con 1 foto',
            subtitleMid: ', ',
            subtitleStrong2: 'propuestas con firma',
            subtitleAnd: ' y ',
            subtitleStrong3: '30 días de contenido',
            subtitleEnd: ' — listo para publicar en minutos.',
            primaryCta: 'Ver soluciones listas',
            secondaryCta: 'Probar Estudio gratis',
            placeholder: '¿Qué resultado quieres hoy? Ej.: 15 publicaciones, propuesta comercial...',
            submit: 'Crear ahora',
            presets: [
              { label: 'Convertir 1 foto en 15 publicaciones', href: studioHref },
              { label: 'Cerrar cliente con propuesta + contrato', href: '/propostas' },
              { label: 'Recibir 30 días de contenido listo', href: '/solucoes' },
              { label: 'Abrir mi equipo de IA ahora', href: '/space' },
            ],
            ribbonCards: [
              { tag: 'Publicaciones', title: '15 fotos comerciales en 2 min', img: '/brand-references/bottle-thermal-3d.jpg', href: studioHref },
              { tag: 'Propuestas', title: 'Contrato + firma + Pix directo', img: '/brand-references/business-card-3d.jpg', href: '/propostas' },
              { tag: 'Marca', title: 'Identidad visual para tu negocio', img: '/brand-references/mug-3d.jpg', href: '/space?view=brand-launch' },
              { tag: 'Campañas', title: 'Creativos listos para anunciar', img: '/brand-references/packaging-box-3d.jpg', href: studioHref },
              { tag: 'Contenido', title: '30 días de Reels y textos', img: '/images/influencer/influencer-destaque.png', href: '/solucoes' },
            ],
            pills: [
              'Cero prompts',
              '1ª vista previa gratis',
              'Pix directo 0% comisión',
              'Firma cursiva + SHA-256',
              'Aprobación humana antes de enviar',
              'Calendario editorial de 30 días',
              'WhatsApp y E-mail en 1 clic',
              'Sin suscripción en Estudio',
            ],
          }
        : {
            eyebrow: 'Sem prompts · Soluções prontas · Só resultado',
            title: 'Chega de escrever prompts. Receba pronto',
            subtitlePre: 'Você não precisa aprender IA nem abrir dez ferramentas. Escolha a solução pronta e saia com ',
            subtitleStrong1: '15 postagens de estúdio com 1 foto',
            subtitleMid: ', ',
            subtitleStrong2: 'propostas com contrato assinado',
            subtitleAnd: ' e ',
            subtitleStrong3: '30 dias de conteúdo',
            subtitleEnd: ' — em minutos.',
            primaryCta: 'Ver soluções prontas',
            secondaryCta: 'Testar Estúdio grátis',
            placeholder: 'Qual resultado você quer pronto hoje? Ex.: 15 postagens, proposta comercial...',
            submit: 'Receber pronto',
            presets: CLAY_PROMPT_PRESETS.map((p) => ({
              ...p,
              href: p.href === '/estudio' ? studioHref : p.href,
            })),
            ribbonCards: SCROLL_RIBBON_TOP.map((c) => ({
              ...c,
              href: c.href === '/estudio' ? studioHref : c.href,
            })),
            pills: SCROLL_RIBBON_PILLS,
          };

  const handlePromptSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const q = promptInput.trim().toLowerCase();
    if (ALBUM_LAUNCH_ONLY && !/foto|álbum|album|estúdio|studio|photo/.test(q)) {
      document.getElementById('solucoes-hoje')?.scrollIntoView({ behavior: 'smooth' });
      return;
    }
    if (q.includes('proposta') || q.includes('contrato') || q.includes('proposal')) {
      router.push('/propostas');
    } else if (
      q.includes('foto') ||
      q.includes('álbum') ||
      q.includes('album') ||
      q.includes('estúdio') ||
      q.includes('studio') ||
      q.includes('photo')
    ) {
      router.push(studioHref);
    } else {
      router.push('/space');
    }
  };

  return (
    <section className="relative overflow-x-clip bg-[#FAF9F6] px-5 pb-16 pt-12 text-[#111111] sm:px-8 sm:pt-16 lg:pb-20">
      <div className="mx-auto max-w-4xl">
        {/* Clean Apple/Notion Headline — calm hierarchy, generous breathing room */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
          className="text-center"
        >
          <span className="inline-flex items-center gap-2 rounded-full border border-[#E7E5DF] bg-white px-3.5 py-1 text-[11.5px] font-medium tracking-[-0.01em] text-[#52525B]">
            <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
            {copy.eyebrow}
          </span>

          <h1 className="mx-auto mt-5 max-w-2xl font-[family-name:var(--font-sora)] text-[2rem] font-semibold leading-[1.08] tracking-[-0.035em] text-[#111111] sm:text-[2.75rem] lg:text-[3.25rem]">
            {copy.title}
            <span className="text-[#E5484D]">.</span>
          </h1>

          <p className="mx-auto mt-4 max-w-[52ch] text-[15px] font-normal leading-[1.65] text-[#52525B] sm:text-[16.5px]">
            {copy.subtitlePre}
            <strong className="font-medium text-[#111111]">{copy.subtitleStrong1}</strong>
            {copy.subtitleMid}
            <strong className="font-medium text-[#111111]">{copy.subtitleStrong2}</strong>
            {copy.subtitleAnd}
            <strong className="font-medium text-[#111111]">{copy.subtitleStrong3}</strong>
            {copy.subtitleEnd}
          </p>

          {ALBUM_LAUNCH_ONLY && <p className="mx-auto mt-5 max-w-xl rounded-xl border border-[#E7E5DF] bg-white px-4 py-3 text-sm text-[#52525B]"><strong className="text-[#111111]">{locale === 'en' ? 'Available now: photo albums.' : locale === 'es' ? 'Disponible ahora: álbumes de fotos.' : 'Disponível agora: álbuns de fotos.'}</strong>{' '}{locale === 'en' ? 'Proposals, Branding, CRM, Influencer AI, Reels and subscriptions: coming soon.' : locale === 'es' ? 'Propuestas, Branding, CRM, Influencer IA, Reels y planes: próximamente.' : 'Propostas e Contratos, Branding, CRM, Influencer IA, Reels e planos: em breve.'}</p>}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-2.5">
            <Link
              href={studioHref}
              className="group inline-flex items-center gap-2 rounded-full bg-[#111111] px-6 py-3 text-[13.5px] font-medium text-white transition-all duration-200 hover:-translate-y-px hover:bg-black"
            >
              <Play className="h-3.5 w-3.5 text-[#E5484D]" />
              {copy.secondaryCta}
              <ArrowRight className="h-3.5 w-3.5 transition-transform duration-200 group-hover:translate-x-0.5" />
            </Link>
            <Link
              href={ALBUM_LAUNCH_ONLY ? '#solucoes-hoje' : '/space'}
              className="group inline-flex items-center gap-2 rounded-full border border-[#DFDDD6] bg-white px-6 py-3 text-[13.5px] font-medium text-[#111111] transition-all duration-200 hover:-translate-y-px hover:border-[#111111]/40"
            >
              {copy.primaryCta}
            </Link>
          </div>
        </motion.div>

        {/* Product Showcase Frame — crisp Apple elevation */}
        <ClayParallaxFrame className="mt-9 sm:mt-11">
          <motion.div
            initial={prefersReducedMotion ? false : { opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.6, delay: 0.08, ease: [0.16, 1, 0.3, 1] }}
            className="relative mx-auto overflow-hidden rounded-[24px] border border-black/10 bg-[#050507] px-4 pt-5 shadow-[0_24px_64px_-32px_rgba(17,17,17,0.28)] sm:px-9 sm:pt-8"
          >
            <img
              src="/images/clauthor-hero-squad.webp"
              alt="CLauthor — AI Studio"
              width={1024}
              height={574}
              className="mx-auto block h-auto w-full max-w-[760px] object-contain"
              loading="eager"
              fetchPriority="high"
              decoding="async"
            />
          </motion.div>
        </ClayParallaxFrame>

        {/* Interactive Prompt Bar */}
        <motion.div
          initial={prefersReducedMotion ? false : { opacity: 0, y: 18 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.65, delay: 0.22, ease: EASE_CLAY }}
          className="mx-auto mt-9 max-w-3xl"
        >
          <form
            onSubmit={handlePromptSubmit}
            className="flex flex-col gap-2 rounded-2xl border border-[#E7E5DF] bg-white p-2 shadow-[0_12px_36px_-18px_rgba(17,17,17,0.14)] sm:flex-row sm:items-center"
          >
            <div className="flex flex-1 items-center gap-2.5 px-3 py-2">
              <Sparkles className="h-4 w-4 shrink-0 text-[#E5484D]" />
              <input
                type="text"
                value={promptInput}
                onChange={(e) => setPromptInput(e.target.value)}
                placeholder={copy.placeholder}
                className="w-full bg-transparent text-sm text-[#111111] placeholder:text-[#8E8E97] focus:outline-none"
              />
            </div>
            <button
              type="submit"
              className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl bg-[#111111] px-5 py-2.5 text-xs font-semibold text-white transition-colors hover:bg-black"
            >
              {copy.submit}
              <ArrowRight className="h-3.5 w-3.5" />
            </button>
          </form>

          <div className="mt-3.5 flex flex-wrap items-center justify-center gap-2">
            {copy.presets.map((preset) => (
              <Link
                key={preset.label}
                href={ALBUM_LAUNCH_ONLY && preset.href !== studioHref ? '#solucoes-hoje' : preset.href}
                className="rounded-full border border-[#E7E5DF] bg-white px-3.5 py-1.5 text-xs font-medium text-[#52525B] transition-colors hover:border-[#111111] hover:text-[#111111]"
              >
                {preset.label}{ALBUM_LAUNCH_ONLY && preset.href !== studioHref ? ` · ${soonLabel(locale)}` : ''}
              </Link>
            ))}
          </div>
        </motion.div>
      </div>

      {/* Continuous Scroll-Scrubbed Opposing Horizontal Showcase Ribbons */}
      <div className="mt-14 space-y-4">
        <ClayScrollTrack direction="left" distance={180} className="flex w-max gap-4 px-4">
          {[...copy.ribbonCards, ...copy.ribbonCards].map((card, i) => (
            <Link
              key={`${card.title}-${i}`}
              href={ALBUM_LAUNCH_ONLY && card.href !== studioHref ? '#solucoes-hoje' : card.href}
              className="group flex w-[280px] shrink-0 items-center gap-3.5 rounded-2xl border border-[#E7E5DF] bg-white p-2.5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#111111] sm:w-[320px]"
            >
              <div className="h-16 w-16 shrink-0 overflow-hidden rounded-xl bg-[#F3F1EC]">
                <img
                  src={card.img}
                  alt={card.title}
                  className="h-full w-full object-cover transition-transform duration-500 group-hover:scale-110"
                  loading="lazy"
                />
              </div>
              <div className="min-w-0 pr-2">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-[0.16em] text-[#E5484D]">
                  {card.tag}{ALBUM_LAUNCH_ONLY && card.href !== studioHref ? ` · ${soonLabel(locale)}` : ''}
                </span>
                <strong className="mt-0.5 block truncate text-xs font-semibold text-[#111111] sm:text-[13px]">
                  {card.title}
                </strong>
              </div>
            </Link>
          ))}
        </ClayScrollTrack>

        <ClayScrollTrack direction="right" distance={150} className="flex w-max gap-2.5 px-4">
          {[...copy.pills, ...copy.pills].map((pill, i) => (
            <span
              key={`${pill}-${i}`}
              className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#E7E5DF] bg-white px-4 py-2 text-xs font-medium text-[#52525B]"
            >
              <span className="h-1.5 w-1.5 rounded-full bg-[#10B981]" />
              {pill}
            </span>
          ))}
        </ClayScrollTrack>
      </div>
    </section>
  );
}

export function WhatToSolveSection() {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const studioHref = localizedPath(locale, '/estudio');

  const tabs =
    locale === 'en'
      ? [
          {
            id: 'estudio',
            label: 'Studio',
            eyebrow: 'AI COMMERCIAL PHOTOGRAPHY',
            title: 'Turn 1 phone photo into 15 studio-grade images.',
            desc: 'True fidelity to your real product or portrait. Try your 1st preview free and unlock the complete album ready to post.',
            href: studioHref,
            cta: 'Open Studio',
            metrics: ['1st preview free', '15 studio photos', 'One-time · no subscription'],
            kind: 'studio' as const,
          },
          {
            id: 'propostas',
            label: 'Proposals & Contracts',
            eyebrow: 'ONE-CLICK DEAL CLOSING',
            title: 'Create proposals, share on WhatsApp, and get paid right after signature.',
            desc: 'AI drafts your proposal + legal clauses, 7 visual templates, cursive signature with SHA-256 audit, and direct Pix payment.',
            href: '/propostas',
            cta: 'Create proposal now',
            metrics: ['7 visual templates', 'Signature + SHA-256', '0% direct Pix fee'],
            kind: 'proposal' as const,
          },
          {
            id: 'conteudo',
            label: '30-Day Content',
            eyebrow: 'MARKETING & EDITORIAL CALENDAR',
            title: '4-week calendar, Reels scripts, and captions in your brand voice.',
            desc: 'No generic prompts: the system learns your business once and delivers ready-to-approve posts.',
            href: '/solucoes',
            cta: 'Explore solutions',
            metrics: ['30 structured days', 'Your brand voice', 'Human approval'],
            kind: 'calendar' as const,
          },
          {
            id: 'workspace',
            label: 'AI Workspace',
            eyebrow: 'REAL-TIME ORCHESTRATION',
            title: 'Coordinate specialized agents in one panel with full audit history.',
            desc: 'From briefing to final deliverable: inspect every step, edit anything, pause in 1 click, and export freely.',
            href: '/space',
            cta: 'Open workspace',
            metrics: ['Full human control', 'Versioned history', 'Free export'],
            kind: 'workspace' as const,
          },
        ]
      : locale === 'es'
        ? [
            {
              id: 'estudio',
              label: 'Estudio',
              eyebrow: 'FOTOGRAFÍA COMERCIAL CON IA',
              title: 'Convierte 1 foto del móvil en 15 fotos de estudio.',
              desc: 'Fidelidad real a tu producto o retrato. Prueba la 1ª vista previa gratis y desbloquea el álbum completo listo para publicar.',
              href: studioHref,
              cta: 'Abrir Estudio',
              metrics: ['1ª vista previa gratis', '15 fotos de estudio', 'Pago único sin mensualidad'],
              kind: 'studio' as const,
            },
            {
              id: 'propostas',
              label: 'Propuestas y Contratos',
              eyebrow: 'CIERRE COMERCIAL EN 1 CLIC',
              title: 'Crea propuestas, envía por WhatsApp y cobra directo tras la firma.',
              desc: 'IA redacta propuesta + cláusulas legales, 7 plantillas visuales, firma cursiva con SHA-256 y cobro directo sin comisiones.',
              href: '/propostas',
              cta: 'Crear propuesta ahora',
              metrics: ['7 plantillas visuales', 'Firma cursiva + SHA-256', 'Cobro directo 0% tasa'],
              kind: 'proposal' as const,
            },
            {
              id: 'conteudo',
              label: 'Contenido 30 Días',
              eyebrow: 'MARKETING Y CALENDARIO EDITORIAL',
              title: 'Calendario de 4 semanas, guiones de Reels y textos con la voz de tu marca.',
              desc: 'Sin prompts genéricos: el sistema aprende tu negocio una vez y entrega piezas listas para tu aprobación.',
              href: '/solucoes',
              cta: 'Explorar soluciones',
              metrics: ['30 días estructurados', 'Voz de tu marca', 'Aprobación humana'],
              kind: 'calendar' as const,
            },
            {
              id: 'workspace',
              label: 'Equipo de Agentes',
              eyebrow: 'ORQUESTACIÓN EN TIEMPO REAL',
              title: 'Coordina agentes especialistas en un solo panel con historial auditable.',
              desc: 'Del briefing al entregable final: revisa cada paso, edita cualquier pieza, pausa en 1 clic y exporta libremente.',
              href: '/space',
              cta: 'Entrar al panel',
              metrics: ['Control humano total', 'Historial versionado', 'Exportación libre'],
              kind: 'workspace' as const,
            },
          ]
        : CLAY_PRODUCT_TABS.map((t) => ({
            ...t,
            href: t.href === '/estudio' ? studioHref : t.href,
          }));

  const sectionCopy =
    locale === 'en'
      ? { eyebrow: 'Ready-made solutions', heading: 'Zero prompts. Pick the solution and get the result.' }
      : locale === 'es'
        ? { eyebrow: 'Soluciones listas', heading: 'Sin prompts. Elige la solución y recibe el resultado.' }
        : { eyebrow: 'Soluções prontas', heading: 'Sem prompt. Escolha a solução e receba o resultado.' };

  const [activeTabId, setActiveTabId] = useState(tabs[0].id);
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? tabs[0];

  return (
    <section
      id="solucoes-hoje"
      className="scroll-mt-20 border-t border-[#E7E5DF] bg-white px-5 py-24 text-[#111111] sm:px-8 lg:py-32"
    >
      <div className="mx-auto max-w-6xl">
        {/* Interactive Tabbed Product Stage */}
        <ClayReveal className="text-center">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#71717A]">
            {sectionCopy.eyebrow}
          </span>
          <h2 className="mx-auto mt-3 max-w-2xl font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-[2.35rem] sm:leading-[1.1]">
            {sectionCopy.heading}
          </h2>

          {/* Pill Tab Switcher */}
          <div className="mt-8 inline-flex flex-wrap justify-center gap-2 rounded-2xl border border-[#E7E5DF] bg-[#FAF9F6] p-1.5">
            {tabs.map((tab) => {
              const active = tab.id === activeTabId;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTabId(tab.id)}
                  className={`relative rounded-xl px-4 py-2 text-xs font-semibold transition-colors sm:text-[13px] ${
                    active ? 'text-white' : 'text-[#52525B] hover:text-[#111111]'
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="clay-product-tab-pill"
                      transition={{ type: 'spring', stiffness: 420, damping: 34 }}
                      className="absolute inset-0 rounded-xl bg-[#111111]"
                    />
                  )}
                  <span className="relative z-10">{tab.label}{ALBUM_LAUNCH_ONLY && tab.kind !== 'studio' ? ` · ${soonLabel(locale)}` : ''}</span>
                </button>
              );
            })}
          </div>
        </ClayReveal>

        {/* Active Tab Stage Card */}
        <ClayReveal delay={0.1} className="mt-8 overflow-hidden rounded-[28px] border border-[#E7E5DF] bg-[#FAF9F6] p-6 sm:p-10">
          <AnimatePresence mode="wait">
            <motion.div
              key={activeTab.id}
              initial={prefersReducedMotion ? false : { opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={prefersReducedMotion ? undefined : { opacity: 0, y: -8 }}
              transition={{ duration: 0.3, ease: EASE_CLAY }}
              className="grid grid-cols-1 items-center gap-8 lg:grid-cols-12"
            >
              <div className="lg:col-span-5">
                <span className="font-mono text-[10.5px] font-semibold uppercase tracking-[0.18em] text-[#E5484D]">
                  {activeTab.eyebrow}
                </span>
                <h3 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold leading-tight tracking-[-0.03em] text-[#111111] sm:text-3xl">
                  {activeTab.title}
                </h3>
                <p className="mt-3 text-sm leading-relaxed text-[#52525B]">
                  {activeTab.desc}
                </p>
                <ul className="mt-5 space-y-2 text-xs font-medium text-[#27272A]">
                  {activeTab.metrics.map((m) => (
                    <li key={m} className="flex items-center gap-2">
                      <Check className="h-3.5 w-3.5 text-[#10B981]" />
                      {m}
                    </li>
                  ))}
                </ul>
                {ALBUM_LAUNCH_ONLY && activeTab.kind !== 'studio' ? <span className="mt-7 inline-flex rounded-full border border-[#D6D3CB] bg-white px-6 py-3 text-xs font-semibold text-[#71717A]">{soonLabel(locale)}</span> : <Link
                  href={activeTab.href}
                  className="mt-7 inline-flex items-center gap-2 rounded-full bg-[#111111] px-6 py-3 text-xs font-semibold text-white transition-transform hover:-translate-y-0.5 hover:bg-black"
                >
                  {activeTab.cta}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>}
              </div>

              <div className="lg:col-span-7">
                {activeTab.kind === 'studio' && (
                  <div className="grid grid-cols-3 gap-3 rounded-2xl border border-[#E7E5DF] bg-white p-3 shadow-sm">
                    {[
                      '/brand-references/bottle-thermal-3d.jpg',
                      '/brand-references/mug-3d.jpg',
                      '/brand-references/packaging-box-3d.jpg',
                    ].map((src) => (
                      <div key={src} className="aspect-[4/5] overflow-hidden rounded-xl bg-[#F3F1EC]">
                        <img
                          src={src}
                          alt="Referência visual do acervo CLauthor"
                          className="h-full w-full object-cover"
                          loading="lazy"
                        />
                      </div>
                    ))}
                  </div>
                )}

                {activeTab.kind === 'proposal' && (
                  <div className="rounded-2xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
                    <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#E7E5DF] pb-4">
                      <span className="font-mono text-[11px] uppercase tracking-wider text-[#71717A]">
                        Proposta Comercial · White-label
                      </span>
                      <span className="rounded-full bg-emerald-50 px-3 py-1 font-mono text-[10.5px] font-semibold text-emerald-700">
                        Assinado · SHA-256 + Pix Direto
                      </span>
                    </div>
                    <div className="mt-5 flex flex-wrap items-end justify-between gap-4">
                      <div>
                        <strong className="block font-[family-name:var(--font-sora)] text-xl font-semibold text-[#111111]">
                          Campanha de Lançamento 30 Dias
                        </strong>
                        <span className="mt-1 block text-xs text-[#52525B]">
                          7 templates · Assinatura cursiva + rubrica · WhatsApp &amp; E-mail
                        </span>
                      </div>
                      <strong className="font-[family-name:var(--font-sora)] text-2xl font-bold text-[#111111]">
                        R$ 4.800
                      </strong>
                    </div>
                    <div className="mt-5 grid grid-cols-3 gap-2 rounded-xl bg-[#FAF9F6] p-3 text-center text-[11px]">
                      <div>
                        <span className="block text-[#71717A]">Prazo</span>
                        <strong className="text-[#111111]">15 dias</strong>
                      </div>
                      <div>
                        <span className="block text-[#71717A]">Taxa Pix</span>
                        <strong className="text-emerald-700">0% direto</strong>
                      </div>
                      <div>
                        <span className="block text-[#71717A]">Validade</span>
                        <strong className="text-[#111111]">7 dias</strong>
                      </div>
                    </div>
                  </div>
                )}

                {activeTab.kind === 'calendar' && (
                  <div className="space-y-2.5 rounded-2xl border border-[#E7E5DF] bg-white p-5 shadow-sm">
                    {[
                      { day: 'Dia 01 · Reels', text: 'Gancho de 3s + roteiro validado + CTA WhatsApp', status: 'Aprovado' },
                      { day: 'Dia 03 · Carrossel', text: '5 provas claras para acelerar a decisão de compra', status: 'Aprovado' },
                      { day: 'Dia 07 · Oferta', text: 'Post de conversão com prova real e link direto', status: 'Aguardando ok' },
                    ].map((row) => (
                      <div
                        key={row.day}
                        className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#E7E5DF] bg-[#FAF9F6] px-4 py-3 text-xs"
                      >
                        <div>
                          <span className="font-mono text-[10.5px] font-semibold text-[#E5484D]">{row.day}</span>
                          <p className="mt-0.5 font-medium text-[#111111]">{row.text}</p>
                        </div>
                        <span className="rounded-full bg-white px-2.5 py-1 font-mono text-[10px] font-semibold text-[#52525B] border border-[#E7E5DF]">
                          {row.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}

                {activeTab.kind === 'workspace' && (
                  <div className="space-y-3 rounded-2xl border border-[#E7E5DF] bg-white p-6 shadow-sm">
                    <div className="flex items-center justify-between border-b border-[#E7E5DF] pb-3 text-xs">
                      <span className="font-mono text-[11px] uppercase text-[#71717A]">Workspace CLauthor</span>
                      <span className="inline-flex items-center gap-1.5 font-semibold text-emerald-700">
                        <span className="h-2 w-2 rounded-full bg-emerald-500" /> Online
                      </span>
                    </div>
                    <p className="text-sm font-medium text-[#111111]">
                      “Crie a proposta, gere as 15 fotos do produto e prepare o calendário de 30 dias — pause antes de enviar para o cliente.”
                    </p>
                    <div className="grid grid-cols-2 gap-2.5 pt-2 text-xs">
                      <div className="rounded-xl bg-[#FAF9F6] p-3">
                        <strong className="block text-[#111111]">Aprovação humana</strong>
                        <span className="text-[#71717A]">Nenhuma ação externa sem seu clique</span>
                      </div>
                      <div className="rounded-xl bg-[#FAF9F6] p-3">
                        <strong className="block text-[#111111]">Memória da empresa</strong>
                        <span className="text-[#71717A]">Tom de voz e ofertas sempre aplicados</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </motion.div>
          </AnimatePresence>
        </ClayReveal>

        {/* Clean Solutions Directory Index */}
        <ClayReveal className="mt-24 flex flex-col justify-between gap-6 md:flex-row md:items-end">
          <div className="max-w-xl">
            <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#71717A]">
              Soluções prontas
            </span>
            <h2 className="mt-2 font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-4xl">
              O que você quer resolver hoje?
            </h2>
          </div>
          <Link
            href="/solucoes"
            className="group inline-flex items-center gap-1.5 text-xs font-semibold text-[#52525B] transition-colors hover:text-[#111111]"
          >
            Explorar todas as soluções
            <ArrowUpRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </Link>
        </ClayReveal>

        <div className="mt-10 grid grid-cols-1 gap-x-10 gap-y-2 md:grid-cols-2">
          {SOLUTIONS_CATALOG.map((sol, idx) => (
            <ClayReveal key={sol.id} delay={(idx % 2) * 0.08} y={20}>
              <Link
                href={`/solucoes?solucao=${sol.id}`}
                className="group flex h-full flex-col justify-between border-t border-[#E7E5DF] py-6 transition-colors hover:border-[#111111]"
              >
                <div>
                  <div className="flex items-center justify-between gap-4 font-mono text-[11px] text-[#71717A]">
                    <span className="transition-colors group-hover:text-[#E5484D]">
                      {String(idx + 1).padStart(2, '0')}
                    </span>
                    <span>{ALBUM_LAUNCH_ONLY ? soonLabel(locale) : sol.estimatedTime}</span>
                  </div>
                  <div className="mt-2.5 flex items-center justify-between gap-4">
                    <h3 className="font-[family-name:var(--font-sora)] text-lg font-semibold tracking-[-0.02em] text-[#111111] sm:text-xl">
                      {sol.name}
                    </h3>
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#E7E5DF] text-[#52525B] transition-all group-hover:border-[#111111] group-hover:bg-[#111111] group-hover:text-white">
                      <ArrowRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                  <p className="mt-2 text-sm leading-relaxed text-[#52525B]">{sol.expectedOutcome}</p>
                </div>
                <div className="mt-4 text-[11.5px] text-[#71717A]">
                  {sol.deliverables.slice(0, 3).join(' · ')}
                </div>
              </Link>
            </ClayReveal>
          ))}
        </div>
      </div>
    </section>
  );
}

export function RealExecutionDemoSection() {
  const { locale } = useI18n();
  const prefersReducedMotion = useReducedMotion();
  const sectionRef = useRef<HTMLElement | null>(null);
  const [activeIdx, setActiveIdx] = useState(0);
  const [userTouched, setUserTouched] = useState(false);

  const demoCopy =
    locale === 'en'
      ? {
          eyebrow: 'Transparent execution · scroll to explore',
          heading: 'Concrete work in progress, not endless chatbots.',
          footerNote: 'Try approving, editing, or pausing this run',
          footerCta: 'Open interactive run',
        }
      : locale === 'es'
        ? {
            eyebrow: 'Ejecución transparente · desplaza para explorar',
            heading: 'Trabajo concreto en marcha, no chatbots sin fin.',
            footerNote: 'Prueba aprobar, editar o pausar esta ejecución',
            footerCta: 'Abrir ejecución interactiva',
          }
        : {
            eyebrow: 'Execução transparente · role para avançar',
            heading: 'Trabalho concreto em andamento, não agentes conversando.',
            footerNote: 'Teste aprovar, editar ou pausar nesta execução',
            footerCta: 'Abrir execução interativa',
          };

  const { scrollYProgress } = useScroll({
    target: sectionRef,
    offset: ['start 70%', 'end 40%'],
  });

  useMotionValueEvent(scrollYProgress, 'change', (latest) => {
    if (prefersReducedMotion || userTouched) return;
    const nextIdx = Math.min(
      DEMO_STAGES.length - 1,
      Math.max(0, Math.floor(latest * DEMO_STAGES.length)),
    );
    if (nextIdx !== activeIdx) setActiveIdx(nextIdx);
  });

  useEffect(() => {
    if (prefersReducedMotion || userTouched) return;
    const id = window.setInterval(() => {
      setActiveIdx((prev) => (prev + 1) % DEMO_STAGES.length);
    }, 5200);
    return () => window.clearInterval(id);
  }, [prefersReducedMotion, userTouched]);

  const activeStage = DEMO_STAGES[activeIdx];

  return (
    <section
      ref={sectionRef}
      id="execucao-real"
      className="scroll-mt-20 border-t border-[#E7E5DF] bg-[#FAF9F6] px-5 py-24 text-[#111111] sm:px-8 lg:py-32"
    >
      <div className="mx-auto max-w-6xl">
        <ClayReveal className="max-w-2xl">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#71717A]">
            {demoCopy.eyebrow}{ALBUM_LAUNCH_ONLY ? ` · ${soonLabel(locale)}` : ''}
          </span>
          <h2 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-[2.35rem] sm:leading-[1.1]">
            {demoCopy.heading}
          </h2>
        </ClayReveal>

        <div className="mt-12 grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
          <ClayReveal delay={0.08} className="lg:col-span-5">
            <div role="tablist" aria-label="Etapas de uma execução real">
              {DEMO_STAGES.map((stage, idx) => {
                const active = idx === activeIdx;
                return (
                  <button
                    key={stage.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setUserTouched(true);
                      setActiveIdx(idx);
                    }}
                    className={`relative flex w-full items-center justify-between gap-4 border-l-2 py-4 pl-5 pr-2 text-left transition-all duration-200 ${
                      active
                        ? 'border-[#E5484D] bg-white/80 text-[#111111] font-semibold'
                        : 'border-[#E7E5DF] text-[#71717A] hover:text-[#111111]'
                    }`}
                  >
                    <span className="flex items-center gap-3 text-[14px]">
                      <span className={`font-mono text-[11px] ${active ? 'text-[#E5484D]' : 'opacity-60'}`}>{stage.num}</span>
                      {stage.label}
                    </span>
                    <span className="font-mono text-[10.5px] opacity-70">{stage.tag}</span>
                  </button>
                );
              })}
            </div>
          </ClayReveal>

          <div className="lg:sticky lg:top-24 lg:col-span-7">
            <div className="overflow-hidden rounded-[24px] border border-[#E7E5DF] bg-white shadow-[0_24px_60px_-28px_rgba(17,17,17,0.14)]">
              <div className="flex items-center justify-between border-b border-[#E7E5DF] px-6 py-4">
                <span className="font-mono text-[11.5px] text-[#71717A]">{activeStage.docName}</span>
                <span className="inline-flex items-center gap-1.5 text-[11px] font-semibold text-[#111111]">
                  <span className="h-1.5 w-1.5 rounded-full bg-[#E5484D]" />
                  {activeStage.tag}
                </span>
              </div>

              <div className="min-h-[290px] p-6 sm:p-8">
                <AnimatePresence mode="wait">
                  <motion.div
                    key={activeStage.id}
                    initial={prefersReducedMotion ? false : { opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={prefersReducedMotion ? undefined : { opacity: 0, y: -6 }}
                    transition={{ duration: 0.28, ease: EASE_CLAY }}
                  >
                    <h3 className="font-[family-name:var(--font-sora)] text-xl font-semibold leading-snug tracking-[-0.02em] text-[#111111] sm:text-2xl">
                      {activeStage.title}
                    </h3>

                    <dl className="mt-6 divide-y divide-[#E7E5DF] border-y border-[#E7E5DF]">
                      {activeStage.lines.map((row) => (
                        <div key={row.k} className="grid grid-cols-1 gap-1 py-4 sm:grid-cols-12 sm:gap-4">
                          <dt className="font-mono text-[11.5px] text-[#71717A] sm:col-span-3">{row.k}</dt>
                          <dd className="flex items-start gap-2 text-[14px] text-[#27272A] sm:col-span-9">
                            <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#E5484D]" />
                            <span>{row.v}</span>
                          </dd>
                        </div>
                      ))}
                    </dl>
                  </motion.div>
                </AnimatePresence>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-4 border-t border-[#E7E5DF] bg-[#FAF9F6] px-6 py-4 sm:px-8">
                <span className="text-xs text-[#71717A]">
                  {ALBUM_LAUNCH_ONLY ? (locale === 'en' ? 'Feature preview only' : locale === 'es' ? 'Solo demostración' : 'Demonstração dos próximos recursos') : demoCopy.footerNote}
                </span>
                {ALBUM_LAUNCH_ONLY ? <span className="text-xs font-semibold text-[#71717A]">{soonLabel(locale)}</span> : <Link
                  href="/execucoes/demo-conteudo-30-dias"
                  className="group inline-flex items-center gap-2 text-xs font-semibold text-[#111111] hover:text-[#E5484D]"
                >
                  {demoCopy.footerCta}
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </Link>}
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}

export function GovernanceTrustSection() {
  const { locale } = useI18n();
  const govCopy =
    locale === 'en'
      ? {
          eyebrow: 'Governance',
          heading: 'Human control over every important decision.',
          specs: [
            { num: '01', title: 'Approval before action', desc: 'Publishing content, sending WhatsApp messages, or updating prices only happens after your explicit approval.' },
            { num: '02', title: 'Full audit history', desc: 'Every step logs what was done, when it ran, which system executed it, and the exact outcome.' },
            { num: '03', title: 'Visible sources', desc: 'Always know which briefing, brand guideline, or document each deliverable used.' },
            { num: '04', title: 'Separated permissions', desc: 'Agents propose, the system validates, you authorize, and connectors execute. Credentials stay protected.' },
            { num: '05', title: 'Pause or cancel in 1 click', desc: 'Continuous operational control to pause, edit, reject, or stop any run instantly.' },
            { num: '06', title: 'Free export', desc: 'Your documents, calendars, scripts, and reports stay versioned and ready to export anywhere.' },
          ],
        }
      : locale === 'es'
        ? {
            eyebrow: 'Gobernanza',
            heading: 'Control humano en cada decisión importante.',
            specs: [
              { num: '01', title: 'Aprobación antes de actuar', desc: 'Publicar contenido, enviar mensajes por WhatsApp o cambiar precios solo ocurre tras tu autorización explícita.' },
              { num: '02', title: 'Historial completo', desc: 'Cada paso registra qué se hizo, cuándo ocurrió, qué sistema lo ejecutó y cuál fue el resultado.' },
              { num: '03', title: 'Fuentes siempre visibles', desc: 'Sabe exactamente en qué briefing, regla de marca o documento se basó cada entregable.' },
              { num: '04', title: 'Permisos separados', desc: 'El agente propone, el sistema valida, tú autorizas y el conector ejecuta. Las credenciales nunca se exponen.' },
              { num: '05', title: 'Pausa o cancela en 1 clic', desc: 'Control operativo continuo para pausar, editar, rechazar o detener cualquier ejecución al instante.' },
              { num: '06', title: 'Exportación libre', desc: 'Tus documentos, calendarios, guiones e informes quedan versionados y listos para llevar adonde quieras.' },
            ],
          }
        : {
            eyebrow: 'Governança',
            heading: 'Controle humano em cada decisão importante.',
            specs: GOVERNANCE_SPECS,
          };

  return (
    <section className="border-t border-[#E7E5DF] bg-white px-5 py-24 text-[#111111] sm:px-8 lg:py-32">
      <div className="mx-auto max-w-6xl">
        <ClayReveal className="max-w-2xl">
          <span className="font-mono text-[11px] font-semibold uppercase tracking-[0.2em] text-[#71717A]">
            {govCopy.eyebrow}
          </span>
          <h2 className="mt-3 font-[family-name:var(--font-sora)] text-2xl font-semibold tracking-[-0.03em] text-[#111111] sm:text-[2.35rem] sm:leading-[1.1]">
            {govCopy.heading}
          </h2>
        </ClayReveal>

        <div className="mt-12 grid grid-cols-1 gap-x-12 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
          {govCopy.specs.map((item, idx) => (
            <ClayReveal key={item.num} delay={(idx % 3) * 0.08} y={20} className="border-t border-[#E7E5DF] pt-6">
              <span className="font-mono text-[11px] font-semibold text-[#E5484D]">{item.num}</span>
              <h3 className="mt-3 font-[family-name:var(--font-sora)] text-base font-semibold tracking-[-0.015em] text-[#111111]">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-[#52525B]">{item.desc}</p>
            </ClayReveal>
          ))}
        </div>
      </div>
    </section>
  );
}

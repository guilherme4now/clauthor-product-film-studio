/** Public roadmap only. These cards must never trigger agent execution. */
export const UPCOMING_SPECIALISTS = [
  { id: 'marketing', title: 'Marketing', description: 'Planejamento de campanhas, conteúdo e criativos.', image: '/images/carousel/carousel-ad-swiss-agency.jpg' },
  { id: 'branding', title: 'Branding', description: 'Identidade visual, logos e materiais de marca.', image: '/brand-mockups/board-04.jpg' },
  { id: 'influencer', title: 'Influencer IA', description: 'Apresentadores virtuais e conteúdo para marcas.', image: '/images/influencer/influencer-destaque.png' },
  { id: 'sites', title: 'Sites', description: 'Páginas digitais e presença online.', image: '/brand-mockups/board-06.jpg' },
  { id: 'commercial', title: 'Comercial', description: 'Propostas, contratos e processos de vendas.', image: '/brand-references/business-card-3d.jpg' },
] as const;

export function SpecialistShowcase({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`grid grid-cols-1 gap-3 min-[380px]:grid-cols-2 ${compact ? '' : 'lg:grid-cols-3 lg:gap-5'}`} aria-label="Especialistas previstos">
      {UPCOMING_SPECIALISTS.map(item => (
        <article key={item.id} aria-label={item.title + ' · Em breve'} className="overflow-hidden rounded-xl border border-current/10 bg-current/[0.025]">
          <div className="aspect-[16/10] overflow-hidden bg-black/10">
            <img src={item.image} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover object-center" />
          </div>
          <div className="p-3 sm:p-4">
            <h3 className="text-sm font-semibold sm:text-base">{item.title}</h3>
            <p className="mt-1 text-xs leading-relaxed opacity-75">{item.description}</p>
            <span className="mt-2 block text-xs font-medium opacity-70">Em breve</span>
          </div>
        </article>
      ))}
    </div>
  );
}

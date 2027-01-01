// Local original and pinned upstream source files. These are browsing demos, not published customer sites.
export const IMPORTED_SITE_TEMPLATES = [
  { id: 'personalizado-livre', name: 'Site criado com IA', label: 'Composição autoral de blocos', segment: 'consultoria', pages: 1, origin: 'clauthor', custom: true },
  { id: 'personalizado-software', name: 'Site de software', label: 'Estrutura original para software e SaaS', segment: 'saas', pages: 1, origin: 'clauthor', custom: true },
  { id: 'personalizado-servicos', name: 'Site de serviços', label: 'Estrutura original para empresas e serviços', segment: 'consultoria', pages: 1, origin: 'clauthor', custom: true },
  { id: 'personalizado-produtos', name: 'Site de produtos', label: 'Estrutura original para catálogo de produtos', segment: 'produtos', pages: 1, origin: 'clauthor', custom: true },
  { id: 'colegio-horizonte', name: 'Colégio Horizonte', label: 'Escola particular, ensino e matrículas', segment: 'escola', pages: 1, origin: 'clauthor', premium: true },
  { id: 'casa-levante', name: 'Casa Levante', label: 'Restaurante árabe e cozinha libanesa', segment: 'restaurante-arabe', pages: 1, origin: 'clauthor', premium: true },
  { id: 'casa-milpa', name: 'Casa Milpa', label: 'Restaurante mexicano e culinária mexicana', segment: 'restaurante-mexicano', pages: 1, origin: 'clauthor', premium: true },
  { id: 'clinica-essencial', name: 'Clínica Essencial', label: 'Clínicas médicas, saúde e atendimento', segment: 'clinica', pages: 1, origin: 'clauthor', premium: true },
  { id: 'nacre-estetica', name: 'Nacre Estética', label: 'Clínica de estética e avaliação de cuidados faciais', segment: 'estetica', pages: 1, origin: 'clauthor', studio: true },
  { id: 'atelier-da-pele', name: 'Ateliê da Pele', label: 'Centro de estética facial e corporal, avaliação personalizada', segment: 'estetica', pages: 1, origin: 'clauthor', studio: true },
  { id: 'onda-one', name: 'Onda One', label: 'Fones de ouvido e equipamentos de áudio', segment: 'audio', pages: 1, origin: 'clauthor' },
  { id: 'prisma-flux', name: 'Prisma Flux', label: 'Agência digital, Web3 e UI/UX', segment: 'design-digital', pages: 1, origin: 'clauthor' },
  { id: 'quadra-nove', name: 'Quadra Nove', label: 'Clube de padel e esportes de raquete', segment: 'padel', pages: 1, origin: 'clauthor' },
  { id: 'sora-sushi', name: 'Sora Sushi', label: 'Sushi e restaurante japonês', segment: 'sushi', pages: 1, origin: 'clauthor' },
  { id: 'mesa-de-brasa', name: 'Mesa de Brasa', label: 'Restaurante gourmet e gastronomia', segment: 'restaurante', pages: 1, origin: 'clauthor' },
  { id: 'roxo-vivo', name: 'Roxo Vivo', label: 'Açaí e bowls de frutas', segment: 'acai', pages: 1, origin: 'clauthor' },
  { id: 'fatia-e-fogo', name: 'Fatia & Fogo', label: 'Pizzaria artesanal e delivery', segment: 'pizzaria', pages: 1, origin: 'clauthor' },
  { id: 'grao-e-pausa', name: 'Grão & Pausa', label: 'Cafeterias e cafés especiais', segment: 'cafeteria', pages: 1, origin: 'clauthor' },
  { id: 'alva-botanica', name: 'Alva Botânica', label: 'Skincare natural e beleza minimalista', segment: 'cosmeticos', pages: 1, origin: 'clauthor' },
  { id: 'serena-botanica', name: 'Serena Botânica', label: 'Skincare, cosméticos e cuidados faciais', segment: 'cosmeticos', pages: 1, origin: 'clauthor', studio: true },
  { id: 'forno-nobre', name: 'Forno Nobre', label: 'Padarias artesanais e confeitaria', segment: 'padaria', pages: 1, origin: 'clauthor' },
  { id: 'velora-skin', name: 'Velora', label: 'Skincare e cuidados faciais', segment: 'cosmeticos', pages: 1, origin: 'clauthor' },
  { id: 'dente-vivo', name: 'Dente Vivo', label: 'Odontologia e implantodontia', segment: 'odontologia', pages: 1, origin: 'clauthor' },
  { id: 'refugio-alto', name: 'Refúgio Alto', label: 'Imóveis de luxo e temporada', segment: 'imobiliaria', pages: 1, origin: 'clauthor' },
  { id: 'raiz-botanica', name: 'Raiz Botânica', label: 'Cosméticos botânicos e produtos capilares', segment: 'cosmeticos', pages: 1, origin: 'clauthor' },
  { id: 'brasa-smash', name: 'Brasa Smash', label: 'Hamburgueria smash e delivery', segment: 'hamburgueria', pages: 1, origin: 'clauthor' },
  { id: 'crosta-quente', name: 'Crosta Quente', label: 'Frango frito, porções crocantes, combos e delivery', segment: 'frango-frito', pages: 1, origin: 'clauthor', studio: true },
  { id: 'noir-burger', name: 'Noir Burger', label: 'Hamburgueria gourmet', segment: 'hamburgueria', pages: 1, origin: 'clauthor' },
  { id: 'vila-smash', name: 'Vila Smash', label: 'Hamburgueria artesanal e cardápio gourmet', segment: 'hamburgueria', pages: 1, origin: 'clauthor', studio: true },
  { id: 'bora-bun', name: 'Bora Bun', label: 'Hamburgueria descontraída, lanches, combos e delivery', segment: 'hamburgueria', pages: 1, origin: 'clauthor', studio: true },
  { id: 'clareza-financeira', name: 'Clareza', label: 'Consultoria e planejamento financeiro', segment: 'consultoria', pages: 1, origin: 'clauthor' },
  { id: 'saldo-claro', name: 'Saldo Claro', label: 'Fintech, gestão financeira e pagamentos', segment: 'saas', pages: 1, origin: 'clauthor', studio: true },
  { id: 'ancora-juridica', name: 'Âncora Jurídica', label: 'Advocacia e direito penal', segment: 'advocacia', pages: 1, origin: 'clauthor' },
  { id: 'aura-beauty', name: 'Aura', label: 'Salão de beleza e estética', segment: 'salao', pages: 1, origin: 'clauthor' },
  { id: 'estudio-orla', name: 'Estúdio Orla', label: 'Salão, estúdio de beleza, cabelo e maquiagem', segment: 'salao', pages: 1, origin: 'clauthor', studio: true },
  { id: 'casa-iris', name: 'Casa Íris', label: 'Salão de beleza, cabelo, maquiagem e tratamentos', segment: 'salao', pages: 1, origin: 'clauthor', studio: true },
  { id: 'amanhecer-massoterapia', name: 'Amanhecer Massoterapia', label: 'Massoterapia, massagem relaxante e bem-estar', segment: 'spa', pages: 1, origin: 'clauthor', studio: true },
  { id: 'refugio-dos-sentidos', name: 'Refúgio dos Sentidos', label: 'Spa premium, experiências de relaxamento e rituais', segment: 'spa', pages: 1, origin: 'clauthor', studio: true },
  { id: 'patio-zen', name: 'Pátio Zen', label: 'Spa urbano, bem-estar, massagens e reservas', segment: 'spa', pages: 1, origin: 'clauthor', studio: true },
  { id: 'fala-mundo', name: 'Fala Mundo', label: 'Escola de idiomas infantil', segment: 'escola', pages: 1, origin: 'clauthor' },
  { id: 'pulso-fit', name: 'Pulso Fit', label: 'Academia e treinamento', segment: 'academia', pages: 1, origin: 'clauthor' },
  { id: 'loop-tech', name: 'Loop Tech', label: 'Loja de eletrônicos', segment: 'produtos', pages: 1, origin: 'clauthor' },
  { id: 'via-motors', name: 'Via Motors', label: 'Concessionária e loja de veículos', segment: 'loja-veiculos', pages: 1, origin: 'clauthor' },
  { id: 'eixo-pecas', name: 'Eixo Peças', label: 'Autopeças, componentes, filtros e acessórios automotivos', segment: 'autopecas', pages: 1, origin: 'clauthor', studio: true },
  { id: 'rota-viva', name: 'Rota Viva', label: 'Locadora de veículos, aluguel de carros e frota', segment: 'locadora', pages: 1, origin: 'clauthor', studio: true },
  { id: 'oficio', name: 'Ofício', label: 'Barbearia luxo e serviços', segment: 'barbearia', pages: 1, origin: 'clauthor' },
  { id: 'estacao-corte', name: 'Estação Corte', label: 'Barbearia tradicional, cortes clássicos e barba', segment: 'barbearia', pages: 1, origin: 'clauthor', studio: true },
  { id: 'bicho-bom', name: 'Bicho Bom', label: 'Pet shop e catálogo de produtos', segment: 'pet', pages: 1, origin: 'clauthor' },
  { id: 'navalha', name: 'Navalha', label: 'Barbearia premium', segment: 'barbearia', pages: 2, origin: 'clauthor' },
  { id: 'ferro-cedro', name: 'Ferro & Cedro', label: 'Barbearia industrial, grooming e atendimento masculino', segment: 'barbearia', pages: 1, origin: 'clauthor', studio: true },
  { id: 'linha', name: 'Linha', label: 'Barbearia moderna', segment: 'barbearia', pages: 2, origin: 'clauthor' },
  { id: 'norte-navalha', name: 'Norte Navalha', label: 'Barbearia urbana, cortes modernos e degradê', segment: 'barbearia', pages: 1, origin: 'clauthor', studio: true },
  { id: 'rito-masculino', name: 'Rito Masculino', label: 'Barbearia elegante, grooming premium e navalha', segment: 'barbearia', pages: 1, origin: 'clauthor', studio: true },
  { id: 'patinhas', name: 'Patinhas', label: 'Pet shop e banho & tosa', segment: 'pet', pages: 2, origin: 'clauthor' },
  { id: 'viva-pet', name: 'Viva Pet', label: 'Clínica veterinária e pet', segment: 'pet', pages: 2, origin: 'clauthor' },
  { id: 'cacau-dourado', name: 'Cacau Dourado', label: 'Chocolateria, bombons e confeitaria artesanal', segment: 'padaria', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'croca-club', name: 'Croca Club', label: 'Snacks, salgadinhos e produtos alimentícios', segment: 'produtos', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'brisa-botanical', name: 'Brisa Botanical', label: 'Bebidas botânicas, sucos e refrigerantes artesanais', segment: 'bebidas', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'grid-zero', name: 'Grid Zero', label: 'Moda de automobilismo, roupas e acessórios esportivos', segment: 'moda', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'eixo-eletrico', name: 'Eixo Elétrico', label: 'Bicicletas elétricas e mobilidade urbana', segment: 'loja-esportiva', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'ciclo-rua', name: 'Ciclo Rua', label: 'Bicicletaria, bicicletas urbanas e ciclismo', segment: 'loja-esportiva', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'cume-livre', name: 'Cume Livre', label: 'Escalada, montanhismo e equipamentos outdoor', segment: 'loja-esportiva', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'arco-movimento', name: 'Arco Movimento', label: 'Estúdio criativo, branding, motion e direção de arte', segment: 'design-digital', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'marca-em-alta', name: 'Marca em Alta', label: 'Portfólio de gestor de tráfego e marketing digital', segment: 'marketing', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'pulso-social', name: 'Pulso Social', label: 'SaaS de gestão de redes sociais e conteúdo', segment: 'saas', pages: 1, origin: 'clauthor', studio: true },
  { id: 'dado-faro', name: 'Dado Faro', label: 'SaaS, análise de dados e plataformas digitais', segment: 'saas', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'vetor-operacional', name: 'Vetor Operacional', label: 'SaaS de gestão de equipes, operações e produtividade', segment: 'saas', pages: 1, origin: 'clauthor', studio: true },
  { id: 'forca-ativa', name: 'Força Ativa', label: 'Academia, treinamento funcional e personal trainer', segment: 'academia', pages: 1, origin: 'clauthor', collection: 'campaign' },
  { id: 'tempo-nobre', name: 'Tempo Nobre', label: 'Relojoaria e acessórios de luxo', segment: 'joalheria', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'trama-urbana', name: 'Trama Urbana', label: 'Moda, vestuário e coleções', segment: 'moda', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'vertice-motors', name: 'Vértice Motors', label: 'Automóveis de luxo e esportivos', segment: 'loja-veiculos', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'sal-e-ambar', name: 'Sal & Âmbar', label: 'Restaurante sofisticado e cozinha autoral', segment: 'restaurante', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'pulso-lider', name: 'Pulso Líder', label: 'Landing page de liderança, comunicação e produtividade', segment: 'cursos-profissionais', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'design-fora', name: 'Design Fora', label: 'Evento online e workshop para designers', segment: 'design-digital', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'virada-criativa', name: 'Virada Criativa', label: 'Página de vendas para mentoria de design e negócios criativos', segment: 'infoprodutor', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'orbita-criativa', name: 'Órbita Criativa', label: 'Agência de marketing, tecnologia e criação', segment: 'marketing', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'carta-fluxo', name: 'Carta Fluxo', label: 'SaaS de e-mail marketing, CRM e automação', segment: 'saas', pages: 1, origin: 'clauthor', studio: true },
  { id: 'canteiro-forte', name: 'Canteiro Forte', label: 'Construtora, engenharia e obras', segment: 'construtora', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'fio-vivo', name: 'Fio Vivo', label: 'Eletricista, instalações e iluminação', segment: 'engenharia', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'casa-da-esperanca', name: 'Casa da Esperança', label: 'Igreja, comunidade e ministérios', segment: 'ong', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'vista-casa', name: 'Vista Casa', label: 'Imobiliária residencial e imóveis contemporâneos', segment: 'imobiliaria', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'modulo-casa', name: 'Módulo Casa', label: 'Casas pré-fabricadas e construção modular', segment: 'construtora', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'ritmo-step', name: 'Ritmo Step', label: 'Loja de tênis e calçados esportivos', segment: 'calcados', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'atelier-norte', name: 'Atelier Norte', label: 'Arquitetura de luxo e design de interiores', segment: 'arquitetura', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'concreto-studio', name: 'Concreto Studio', label: 'Portfólio de arquitetura contemporânea e brutalista', segment: 'arquitetura', pages: 1, origin: 'clauthor', collection: 'editorial' },
  { id: 'liftoff', name: 'Liftoff', label: 'Lançamentos e lista de espera', segment: 'startup', pages: 3 },
  { id: 'ledgerline', name: 'Ledgerline', label: 'Fintech e serviços financeiros', segment: 'saas', pages: 2 },
  { id: 'marigold', name: 'Marigold', label: 'Casamentos e celebrações', segment: 'casamento', pages: 2 },
  { id: 'northgate', name: 'Northgate', label: 'Escolas e instituições de ensino', segment: 'escola', pages: 2 },
  { id: 'syllabus', name: 'Syllabus', label: 'Cursos online', segment: 'cursos-online', pages: 2 },
  { id: 'shortlist', name: 'Shortlist', label: 'Empregos e recrutamento', segment: 'rh', pages: 2 },
  { id: 'locale', name: 'Locale', label: 'Guias e diretórios locais', segment: 'agencia-viagens', pages: 2 },
  { id: 'pressroom', name: 'Pressroom', label: 'Blog, revista e notícias', segment: 'portal-noticias', pages: 2 },
  { id: 'caseworth', name: 'Caseworth', label: 'Advocacia e consultoria jurídica', segment: 'advocacia', pages: 2 },
  { id: 'openhands', name: 'Openhands', label: 'ONGs e projetos sociais', segment: 'ong', pages: 2 },
  { id: 'tavola', name: 'Tavola', label: 'Restaurantes', segment: 'restaurante', pages: 2 },
  { id: 'havenhomes', name: 'Haven Homes', label: 'Imobiliárias', segment: 'imobiliaria', pages: 2 },
  { id: 'meridian', name: 'Meridian', label: 'Clínicas', segment: 'clinica', pages: 2 },
  { id: 'commerce', name: 'Commerce', label: 'Lojas e produtos', segment: 'produtos', pages: 3 },
  { id: 'lantern', name: 'Lantern', label: 'Hotéis e resorts', segment: 'hotel', pages: 2 },
  { id: 'stratos', name: 'Stratos', label: 'Tecnologia e SaaS', segment: 'tech', pages: 7 },
  { id: 'northmark', name: 'Northmark', label: 'Agências e empresas', segment: 'consultoria', pages: 2 },
  { id: 'atelier', name: 'Atelier', label: 'Portfólios criativos', segment: 'moda', pages: 2 },
  { id: 'drafthouse', name: 'Drafthouse', label: 'Arquitetura e interiores', segment: 'arquitetura', pages: 2 },
  { id: 'forecourt', name: 'Forecourt', label: 'Lojas de veículos', segment: 'loja-veiculos', pages: 2 },
  { id: 'ironworks', name: 'Ironworks', label: 'Academias e fitness', segment: 'academia', pages: 1 },
  { id: 'bedrock', name: 'Bedrock', label: 'Construção e engenharia', segment: 'construtora', pages: 2 },
  { id: 'summit-conf', name: 'Summit', label: 'Eventos e conferências', segment: 'festival', pages: 1 },
] as const;

export type ImportedSiteTemplate = (typeof IMPORTED_SITE_TEMPLATES)[number];

/** Retired from discovery only. These IDs and files remain resolvable so saved
 * drafts, shared links, downloads and published customer websites stay intact. */
export const RETIRED_SITE_MODEL_IDS: ReadonlySet<string> = new Set([
  'marigold', 'northgate', 'syllabus', 'shortlist', 'locale', 'pressroom',
  'caseworth', 'openhands', 'tavola', 'havenhomes', 'meridian', 'commerce',
  'lantern', 'stratos', 'northmark', 'atelier', 'drafthouse',
] satisfies ImportedSiteTemplate['id'][]);

export const VISIBLE_IMPORTED_SITE_TEMPLATES = IMPORTED_SITE_TEMPLATES.filter(
  template => !RETIRED_SITE_MODEL_IDS.has(template.id) && !('custom' in template),
);

/** Editorial curation: six distinct industries, then original showcase work,
 * then standard and legacy sites. The catalog stays complete and searchable. */
export const FEATURED_SITE_MODEL_IDS = [
  'mesa-de-brasa', 'nacre-estetica', 'pulso-social', 'vertice-motors',
  'ferro-cedro', 'atelier-norte',
] as const satisfies readonly ImportedSiteTemplate['id'][];

export function rankSiteModels(models: readonly ImportedSiteTemplate[], preferred: readonly ImportedSiteTemplate[] = []) {
  const preferredIds = new Set(preferred.map(model => model.id));
  const score = (model: ImportedSiteTemplate) => {
    const featured = (FEATURED_SITE_MODEL_IDS as readonly string[]).indexOf(model.id);
    if (featured >= 0) return featured;
    if ('premium' in model || 'studio' in model || 'collection' in model) return 10;
    if ('origin' in model) return 20;
    return 30;
  };
  return [...models].sort((a, b) => Number(preferredIds.has(b.id)) - Number(preferredIds.has(a.id)) || (preferredIds.has(a.id) && preferredIds.has(b.id) ? 0 : score(a) - score(b)));
}

export function importedSiteUrl(id: ImportedSiteTemplate['id']) {
  return `/site-models/${id}/index.html`;
}

/** Original MIT-licensed HTML, CSS and JavaScript; the pinned version matches these demos. */
export function importedSiteSourceUrl(id: ImportedSiteTemplate['id']) {
  const model = IMPORTED_SITE_TEMPLATES.find(template => template.id === id);
  if (model && 'origin' in model) return null; // Full original code is available from the editor's ZIP export.
  return `https://github.com/ColorlibHQ/bootstrap-templates/tree/feebd4716ef5c9149613b3c5a78030c34cbf846d/${id}`;
}

import { generateChatWithFailover } from '@/lib/ai/ai-failover.server';
import { findExactBrandingSegment } from '@/lib/branding/segment-intelligence';
import type { BrandBrief, NameRefineMode } from './domain';

/** Port so the pipeline can be tested without calling a model. */
export interface BrandNameGenerator {
  positioning(brief: BrandBrief): Promise<{ text: string; model: string }>;
  names(input: {
    brief: BrandBrief;
    positioning: string;
    mode: NameRefineMode;
    focus?: string;
    exclude: string[];
    count: number;
  }): Promise<{ raw: unknown; model: string }>;
}

const SYSTEM = `Você é diretor de estratégia de marca da CLauthor. Responda sempre em JSON válido, sem markdown.
Regras: não invente dados de mercado, não afirme disponibilidade de registro, domínio ou marca; apenas sugira.
Nomes devem ser pronunciáveis, sem ofensas ou duplo sentido ruim no idioma e mercado informados, e não copiar marcas famosas. Respeite a especialidade confirmada e nunca troque a culinária, o produto ou o serviço por outro. Não invente traduções, origens ou significado estrangeiro; trate referências culturais com precisão e respeito.`;

const MODE_HINT: Record<NameRefineMode, string> = {
  more: 'Traga opções novas e variadas.',
  sophisticated: 'Priorize nomes sofisticados, elegantes, de aparência premium.',
  shorter: 'Priorize nomes curtos (até 7 letras), fáceis de lembrar.',
  portuguese: 'Priorize nomes em português ou com raiz portuguesa.',
  international: 'Priorize nomes internacionais, fáceis de pronunciar em vários idiomas.',
  positioning: 'Siga rigorosamente o posicionamento pedido pelo cliente.',
};

function briefText(b: BrandBrief): string {
  return [
    `Negócio: ${b.brief}`,
    b.segment && `Segmento confirmado: ${b.segment}`,
    b.specialty && `Especialidade confirmada (prioridade sobre categoria genérica): ${b.specialty}`,
    b.differential && `Diferencial real informado: ${b.differential}`,
    b.audience && `Público-alvo: ${b.audience}`,
    b.region && `Cidade/Região: ${b.region}`,
    b.positioning && `Posicionamento: ${b.positioning}`,
    b.style.length ? `Estilo: ${b.style.join(', ')}` : '',
    b.desiredPersonality?.length ? `Personalidade desejada: ${b.desiredPersonality.join(', ')}` : '',
    b.requiredWords?.length ? `Palavras que deseja usar: ${b.requiredWords.join(', ')}` : '',
    b.forbiddenWords?.length ? `Palavras proibidas (NUNCA usar): ${b.forbiddenWords.join(', ')}` : '',
    b.priceRange && `Faixa de preço: ${b.priceRange}`,
    `Idioma: ${b.locale}. Mercado: ${b.market}.`,
  ]
    .filter(Boolean)
    .join('\n');
}

async function complete(system: string, user: string): Promise<{ text: string; model: string } | null> {
  const res = await generateChatWithFailover({
    messages: [
      { role: 'system', content: system },
      { role: 'user', content: user },
    ],
    jsonMode: true,
    // Limit multi-provider retries to a single interactive naming budget.
    signal: AbortSignal.timeout(45_000),
    skipPublicFallback: true,
  });
  if (res.ok && res.text.trim()) {
    return { text: res.text, model: `${res.provider}:${res.model}` };
  }
  return null;
}

export function parseJson(text: string): unknown {
  try {
    return JSON.parse(text.replace(/^```(?:json)?\s*|\s*```$/g, '').trim());
  } catch {
    return null;
  }
}

/**
 * Built-in resilient naming engine used ONLY when all external AI providers are out of credits
 * or unconfigured — guarantees the user can still generate 10 tailored names, check real RDAP/INPI,
 * and build Brand DNA + Logos + Mockups + Website without ever hitting a dead-end error.
 */
export function buildFallbackNames(input: {
  brief: BrandBrief;
  mode: NameRefineMode;
  focus?: string;
  exclude: string[];
  count: number;
}): { names: Array<Record<string, unknown>> } {
  const text = `${input.brief.brief} ${input.focus ?? ''}`.toLowerCase();
  const excluded = new Set(input.exclude.map((e) => e.trim().toLowerCase()));

  type PoolEntry = { name: string; concept: string; personality: string[]; rationale: string };
  const pools: Record<string, PoolEntry[]> = {
    fitness: [
      { name: 'Veloce', concept: 'Velocidade e elegância em movimento', personality: ['Forte', 'Premium', 'Dinâmica'], rationale: 'Sonoridade italiana ágil que transmite performance e sofisticação.' },
      { name: 'Kora Fit', concept: 'Núcleo de força e equilíbrio feminino', personality: ['Minimalista', 'Forte', 'Moderna'], rationale: 'Curto, fácil de pronunciar e forte em etiquetas e peças esportivas.' },
      { name: 'Alva Move', concept: 'Energia limpa de cada amanhecer', personality: ['Luminosa', 'Minimalista', 'Elegante'], rationale: 'Combina leveza visual com movimento constante.' },
      { name: 'Nerva', concept: 'Fibra, foco e alta performance', personality: ['Intensa', 'Sofisticada', 'Autêntica'], rationale: 'Nome de 5 letras marcante e distinto no varejo esportivo.' },
      { name: 'Solaia', concept: 'Vitalidade solar e confiança', personality: ['Radiante', 'Feminina', 'Premium'], rationale: 'Musicalidade suave e memorável para marca de lifestyle ativo.' },
      { name: 'Tria Active', concept: 'Tríade corpo, mente e ritmo', personality: ['Contemporânea', 'Equilibrada', 'Forte'], rationale: 'Estrutura limpa que facilita extensão de linhas e coleções.' },
      { name: 'Lumea', concept: 'Presença que ilumina o treino', personality: ['Elegante', 'Minimalista', 'Inspiradora'], rationale: 'Estética editorial ideal para moda fitness de alto padrão.' },
      { name: 'Brava Lab', concept: 'Coragem com design de precisão', personality: ['Ousada', 'Urbana', 'Técnica'], rationale: 'Une atitude brasileira com posicionamento técnico moderno.' },
      { name: 'Verto', concept: 'Transformação contínua em movimento', personality: ['Direta', 'Moderna', 'Forte'], rationale: 'Curto, internacional e ótimo para monograma geométrico.' },
      { name: 'Zela', concept: 'Cuidado rigoroso com cada detalhe', personality: ['Sofisticada', 'Acolhedora', 'Premium'], rationale: 'Raiz portuguesa de zelo com estética contemporânea.' },
      { name: 'Mova Studio', concept: 'Movimento como expressão de estilo', personality: ['Editorial', 'Clean', 'Ativa'], rationale: 'Fácil de lembrar e versátil para e-commerce e espaço físico.' },
      { name: 'Auren', concept: 'Aura de excelência e resistência', personality: ['Luxuosa', 'Minimalista', 'Sólida'], rationale: 'Sonoridade global com apelo premium imediato.' },
    ],
    food: [
      { name: 'Torra Viva', concept: 'Café fresco com origem rastreável', personality: ['Artesanal', 'Acolhedora', 'Autêntica'], rationale: 'Comunica frescor e processo autoral na primeira leitura.' },
      { name: 'Bruma Café', concept: 'Aroma quente das manhãs de serra', personality: ['Poética', 'Minimalista', 'Premium'], rationale: 'Evoca atmosfera sensorial e design autoral.' },
      { name: 'Grão Nômade', concept: 'Seleção de microlotes de diferentes regiões', personality: ['Curiosa', 'Moderna', 'Artesanal'], rationale: 'Storytelling forte para cafés especiais e gastronomia.' },
      { name: 'Olaria Sabor', concept: 'Feito à mão com tempo e técnica', personality: ['Quente', 'Genuína', 'Sofisticada'], rationale: 'Associa gastronomia à precisão artesanal.' },
      { name: 'Faro Mesa', concept: 'Curadoria de ingredientes marcantes', personality: ['Editorial', 'Contemporânea', 'Elegante'], rationale: 'Curto e versátil para restaurante, café ou empório.' },
      { name: 'Cuma', concept: 'Calor, encontro e pausa de qualidade', personality: ['Minimalista', 'Memorável', 'Acolhedora'], rationale: '4 letras fáceis de gravar em copos, sacolas e fachada.' },
      { name: 'Savia', concept: 'Essência natural dos ingredientes', personality: ['Orgânica', 'Refinada', 'Moderna'], rationale: 'Sonoridade limpa que funciona em português e fora do Brasil.' },
      { name: 'Lareira Co.', concept: 'Hospitalidade contemporânea e conforto', personality: ['Aconchegante', 'Premium', 'Humana'], rationale: 'Forte apelo emocional e memorabilidade imediata.' },
      { name: 'Balsa', concept: 'Pausa tranquila no ritmo da cidade', personality: ['Urbana', 'Clean', 'Autêntica'], rationale: 'Nome curto em português com personalidade própria.' },
      { name: 'Mina Torra', concept: 'Riqueza de grãos selecionados', personality: ['Brasileira', 'Forte', 'Artesanal'], rationale: 'Homenageia a tradição cafeeira com roupagem moderna.' },
      { name: 'Pausa Boa', concept: 'Ritual diário de prazer simples', personality: ['Próxima', 'Leve', 'Memorável'], rationale: 'Conversacional e excelente para fidelização local.' },
      { name: 'Vero Grão', concept: 'Verdade e pureza em cada xícara', personality: ['Sofisticada', 'Honesta', 'Clássica'], rationale: 'Passa confiança e qualidade superior de imediato.' },
    ],
    tech: [
      { name: 'NexoFlow', concept: 'Conexão inteligente entre dados e caixa', personality: ['Precisa', 'Moderna', 'Confiável'], rationale: 'Comunica integração e fluidez operacional para PMEs.' },
      { name: 'ClaroAI', concept: 'Decisões financeiras sem complexidade', personality: ['Transparente', 'Ágil', 'Inteligente'], rationale: 'Direto ao ponto e fácil de lembrar em buscas.' },
      { name: 'PulsoHQ', concept: 'O ritmo do negócio em tempo real', personality: ['Dinâmica', 'Tecnológica', 'Forte'], rationale: 'Transmite controle contínuo e visão executiva.' },
      { name: 'Vetra', concept: 'Direção e vetor de crescimento', personality: ['Minimalista', 'Global', 'Sofisticada'], rationale: 'Curto, pronunciável em qualquer idioma e ótimo para SaaS.' },
      { name: 'Konto', concept: 'Gestão simplificada de contas e fluxo', personality: ['Objetiva', 'Moderna', 'Acessível'], rationale: '5 letras com raiz financeira clara e visual limpo.' },
      { name: 'LuminaOS', concept: 'Clareza operacional movida por IA', personality: ['Inovadora', 'Premium', 'Estruturada'], rationale: 'Posiciona o produto como sistema central da empresa.' },
      { name: 'Rumo Labs', concept: 'Inteligência aplicada ao próximo passo', personality: ['Estratégica', 'Brasileira', 'Ágil'], rationale: 'Une proximidade em português com perfil tech.' },
      { name: 'Sinta', concept: 'Síntese automática de números complexos', personality: ['Clean', 'Rápida', 'Memorável'], rationale: 'Curto, original e fácil de transformar em ícone.' },
      { name: 'Bússola Fin', concept: 'Orientação segura para pequenas empresas', personality: ['Confiável', 'Humana', 'Clara'], rationale: 'Metáfora universal de direção financeira.' },
      { name: 'Orbeon', concept: 'Visão 360 graus da operação', personality: ['Robusta', 'Global', 'Tecnológica'], rationale: 'Sonoridade internacional forte para escalar B2B.' },
      { name: 'Dobra', concept: 'Multiplique eficiência com automação', personality: ['Ousada', 'Simples', 'Brasileira'], rationale: 'Verbo curto que remete a ganho real de escala.' },
      { name: 'Acento', concept: 'Foco exato no que move o resultado', personality: ['Editorial', 'Precisa', 'Diferenciada'], rationale: 'Foge dos clichês genéricos de software.' },
    ],
    beauty: [
      { name: 'Orvalho', concept: 'Hidratação pura e frescor botânico', personality: ['Natural', 'Delicada', 'Sofisticada'], rationale: 'Imagem sensorial imediata de pele limpa e fresca.' },
      { name: 'Selva Pure', concept: 'Ativos brasileiros com ciência limpa', personality: ['Botânica', 'Premium', 'Moderna'], rationale: 'Equilibra origem natural com estética minimalista.' },
      { name: 'Lira Skin', concept: 'Harmonia e leveza na rotina diária', personality: ['Elegante', 'Clean', 'Feminina'], rationale: 'Curto, musical e sofisticado em frascos minimalistas.' },
      { name: 'Nua Terra', concept: 'Fórmulas essenciais sem excessos', personality: ['Honesta', 'Vegana', 'Editorial'], rationale: 'Comunica clean beauty e transparência de ingredientes.' },
      { name: 'Florae', concept: 'Essência floral em alta concentração', personality: ['Refinada', 'Botânica', 'Global'], rationale: 'Sonoridade internacional com raiz orgânica clara.' },
      { name: 'Seda Viva', concept: 'Toque macio com ativos regeneradores', personality: ['Sensorial', 'Acolhedora', 'Premium'], rationale: 'Evoca textura e resultado visível na pele.' },
      { name: 'Aurea Botânica', concept: 'Luminosidade natural de alto padrão', personality: ['Luxuosa', 'Pura', 'Solar'], rationale: 'Posicionamento elevado para linha de skincare.' },
      { name: 'Velaia', concept: 'Cuidado gentil e proteção diária', personality: ['Suave', 'Memorável', 'Contemporânea'], rationale: 'Nome autoral com alta diferenciação no mercado.' },
      { name: 'Pétala Lab', concept: 'Natureza validada por ciência dermatológica', personality: ['Científica', 'Delicada', 'Confiável'], rationale: 'Une eficácia clínica e apelo botânico.' },
      { name: 'Brisa Derm', concept: 'Respiro leve para peles sensíveis', personality: ['Fresca', 'Clean', 'Segura'], rationale: 'Fácil de lembrar e direto ao benefício.' },
      { name: 'Calma Pele', concept: 'Ritual minimalista de equilíbrio cutâneo', personality: ['Serena', 'Brasileira', 'Autêntica'], rationale: 'Conversa diretamente com o desejo de rotina simples.' },
      { name: 'Lumen Bio', concept: 'Viço natural com biotecnologia limpa', personality: ['Moderna', 'Premium', 'Sustentável'], rationale: 'Forte apelo contemporâneo e internacional.' },
    ],
    health: [
      { name: 'Vitalia', concept: 'Saúde plena e cuidado contínuo', personality: ['Acolhedora', 'Confiável', 'Moderna'], rationale: 'Sonoridade limpa e luminosa que transmite vida e confiança clínica.' },
      { name: 'Clínica Plena', concept: 'Atendimento integral centrado no paciente', personality: ['Humana', 'Clara', 'Premium'], rationale: 'Direto, acolhedor e com ótima percepção de excelência.' },
      { name: 'Alvorada Med', concept: 'Novo começo em saúde preventiva', personality: ['Esperançosa', 'Sólida', 'Brasileira'], rationale: 'Forte vínculo emocional e fácil memorização local.' },
      { name: 'Sana Vita', concept: 'Equilíbrio, prevenção e bem-estar real', personality: ['Clássica', 'Segura', 'Elegante'], rationale: 'Raiz latina universalmente associada à saúde.' },
      { name: 'Lumen Saúde', concept: 'Diagnóstico preciso e cuidado humanizado', personality: ['Tecnológica', 'Limpa', 'Confiável'], rationale: 'Combina precisão clínica com acolhimento.' },
      { name: 'Cuidar+', concept: 'Atenção contínua em cada etapa', personality: ['Próxima', 'Moderna', 'Direta'], rationale: 'Curto, contemporâneo e excelente para aplicativo e fachada.' },
      { name: 'BioNúcleo', concept: 'Ciência médica integrada em um só lugar', personality: ['Técnica', 'Robusta', 'Atual'], rationale: 'Passa autoridade para clínicas multidisciplinares.' },
      { name: 'Serena Odonto', concept: 'Experiência leve e sem medo no consultório', personality: ['Suave', 'Premium', 'Humana'], rationale: 'Quebra a ansiedade típica do segmento odontológico.' },
      { name: 'Veredas Saúde', concept: 'Caminhos claros para viver melhor', personality: ['Brasileira', 'Acolhedora', 'Autoral'], rationale: 'Diferenciado e memorável no mercado de clínicas.' },
      { name: 'Acalma', concept: 'Bem-estar emocional e clínico em harmonia', personality: ['Minimalista', 'Gentil', 'Memorável'], rationale: 'Perfeito para psicologia, terapias e medicina integrativa.' },
      { name: 'Nexo Clínico', concept: 'Especialistas conectados pelo seu histórico', personality: ['Inteligente', 'Organizada', 'Moderna'], rationale: 'Comunica agilidade e cuidado coordenado.' },
      { name: 'VivaMed', concept: 'Saúde acessível com padrão superior', personality: ['Enérgica', 'Direta', 'Confiável'], rationale: 'Fácil de pronunciar e forte em mídia local.' },
    ],
    pet: [
      { name: 'Pata Nobre', concept: 'Cuidado premium para cães e gatos', personality: ['Carinhosa', 'Premium', 'Confiável'], rationale: 'Comunica imediatamente o segmento pet com toque sofisticado.' },
      { name: 'Bicho Feliz', concept: 'Alegria, saúde e bem-estar animal', personality: ['Alegre', 'Próxima', 'Acolhedora'], rationale: 'Simpático, fácil de lembrar e ótimo para bairro e Instagram.' },
      { name: 'Focinho Lab', concept: 'Nutrição e estética pet baseada em ciência', personality: ['Moderna', 'Criativa', 'Técnica'], rationale: 'Une carinho com posicionamento atual de petshop boutique.' },
      { name: 'Casa da Pata', concept: 'Um segundo lar para o seu pet', personality: ['Calorosa', 'Humana', 'Segura'], rationale: 'Ideal para creche, hotelzinho, banho e tosa.' },
      { name: 'Lobo Manso', concept: 'Estilo urbano e cuidado de verdade', personality: ['Autoral', 'Cool', 'Memorável'], rationale: 'Nome com personalidade única que se destaca no feed.' },
      { name: 'Zelo Pet', concept: 'Carinho técnico em cada detalhe', personality: ['Clean', 'Confiável', 'Premium'], rationale: 'Curto, elegante e excelente para clínica veterinária.' },
      { name: 'Amicão', concept: 'Amizade verdadeira em forma de cuidado', personality: ['Afetiva', 'Brasileira', 'Divertida'], rationale: 'Jogo de palavras imediato e super memorável.' },
      { name: 'Ninho Pet', concept: 'Aconchego, segurança e proteção', personality: ['Delicada', 'Acolhedora', 'Moderna'], rationale: 'Transmite calma e confiança para tutores exigentes.' },
      { name: 'VetViva', concept: 'Medicina veterinária moderna e ágil', personality: ['Profissional', 'Clara', 'Segura'], rationale: 'Direto ao ponto para clínicas e hospitais veterinários.' },
      { name: 'Pelos & Co.', concept: 'Estética animal de padrão boutique', personality: ['Editorial', 'Clean', 'Chic'], rationale: 'Perfeito para banho e tosa premium e acessórios.' },
    ],
    barber: [
      { name: 'Navalha Clube', concept: 'Tradição clássica com conforto moderno', personality: ['Masculina', 'Clássica', 'Premium'], rationale: 'Evoca ritual de barbearia tradicional e clube exclusivo.' },
      { name: 'Barba Brava', concept: 'Atitude, precisão e estilo próprio', personality: ['Forte', 'Brasileira', 'Autêntica'], rationale: 'Marcante, fácil de lembrar e forte em fachada e produtos.' },
      { name: 'Corte & Malte', concept: 'Experiência completa de cuidado e resenha', personality: ['Sofisticada', 'Urbana', 'Acolhedora'], rationale: 'Comunica lifestyle masculino além do corte.' },
      { name: 'Oficina do Fio', concept: 'Precisão artesanal em cada detalhe', personality: ['Artesanal', 'Moderna', 'Técnica'], rationale: 'Valoriza a habilidade do barbeiro.' },
      { name: 'Dom Cavalheiro', concept: 'Elegância atemporal masculina', personality: ['Nobre', 'Clássica', 'Refinada'], rationale: 'Eleva o ticket médio e a percepção de serviço.' },
      { name: 'Fio Negro', concept: 'Estética dark minimalista de alta precisão', personality: ['Minimalista', 'Urbana', 'Premium'], rationale: 'Excelente para logo geométrico e linha própria de pomadas.' },
      { name: 'Confraria Corte', concept: 'Ponto de encontro de estilo e confiança', personality: ['Exclusiva', 'Próxima', 'Forte'], rationale: 'Cria senso de comunidade e recorrência mensal.' },
      { name: 'Vigo Barber', concept: 'Vigor, ritmo urbano e acabamento limpo', personality: ['Contemporânea', 'Ágil', 'Clean'], rationale: 'Curto, internacional e fácil de fixar.' },
    ],
    legal: [
      { name: 'Veredito', concept: 'Clareza jurídica e decisões seguras', personality: ['Forte', 'Autoridade', 'Direta'], rationale: 'Palavra poderosa que transmite confiança e domínio técnico.' },
      { name: 'Ápice Jurídico', concept: 'Estratégia legal de alto nível', personality: ['Sólida', 'Executiva', 'Premium'], rationale: 'Comunica excelência para empresas e clientes exigentes.' },
      { name: 'Balanço Claro', concept: 'Contabilidade transparente e consultiva', personality: ['Transparente', 'Moderna', 'Confiável'], rationale: 'Quebra a imagem burocrática da contabilidade tradicional.' },
      { name: 'Norte Legal', concept: 'Segurança jurídica para crescer sem riscos', personality: ['Estratégica', 'Clara', 'Atual'], rationale: 'Fácil de lembrar e excelente para B2B.' },
      { name: 'Lexa Consultoria', concept: 'Direito empresarial ágil e descomplicado', personality: ['Contemporânea', 'Precisa', 'Digital'], rationale: 'Curto, moderno e registrável.' },
      { name: 'Pacto Contábil', concept: 'Parceria real nos números da empresa', personality: ['Humana', 'Séria', 'Próxima'], rationale: 'Transmite compromisso de longo prazo.' },
      { name: 'Vértice Direito', concept: 'Visão estratégica e defesa técnica', personality: ['Sofisticada', 'Firme', 'Editorial'], rationale: 'Elegante em cartões, propostas e site institucional.' },
      { name: 'Exata Finanças', concept: 'Precisão fiscal e inteligência tributária', personality: ['Objetiva', 'Confiável', 'Técnica'], rationale: 'Direto ao ponto e fácil de encontrar no Google.' },
    ],
    realestate: [
      { name: 'Morada Alta', concept: 'Imóveis selecionados com padrão elevado', personality: ['Sofisticada', 'Sólida', 'Brasileira'], rationale: 'Comunica alto padrão e acolhimento residencial.' },
      { name: 'Traço Urbano', concept: 'Arquitetura e imóveis com design autoral', personality: ['Contemporânea', 'Criativa', 'Minimalista'], rationale: 'Ideal para arquitetura, interiores e incorporadoras.' },
      { name: 'Viga & Forma', concept: 'Engenharia precisa e estética duradoura', personality: ['Técnica', 'Robusta', 'Elegante'], rationale: 'Une estrutura e design com autoridade.' },
      { name: 'Horizonte Lar', concept: 'O próximo capítulo da sua família', personality: ['Humana', 'Inspiradora', 'Confiável'], rationale: 'Forte apelo emocional para vendas residenciais.' },
      { name: 'Atrium Imóveis', concept: 'Curadoria arquitetônica de espaços únicos', personality: ['Luxuosa', 'Clássica', 'Global'], rationale: 'Referência arquitetônica nobre e memorável.' },
      { name: 'Base Forte', concept: 'Construção civil com prazo e confiança', personality: ['Firme', 'Direta', 'Honesta'], rationale: 'Passa segurança imediata para obras e reformas.' },
      { name: 'Solaris Construtora', concept: 'Empreendimentos luminosos e sustentáveis', personality: ['Moderna', 'Premium', 'Visionária'], rationale: 'Sonoridade marcante para lançamentos imobiliários.' },
      { name: 'Pátio Studio', concept: 'Espaços pensados para viver bem', personality: ['Clean', 'Editorial', 'Acolhedora'], rationale: 'Curto, poético e ótimo para estúdio de arquitetura.' },
    ],
    education: [
      { name: 'Farol Academy', concept: 'Direção clara para acelerar sua carreira', personality: ['Inspiradora', 'Moderna', 'Forte'], rationale: 'Metáfora imediata de guia e aprendizado prático.' },
      { name: 'Saber Vivo', concept: 'Educação prática que gera resultado real', personality: ['Humana', 'Dinâmica', 'Brasileira'], rationale: 'Próximo, acolhedor e fácil de lembrar.' },
      { name: 'Impulso Edu', concept: 'Do conhecimento à ação em menos tempo', personality: ['Ágil', 'Jovem', 'Objetiva'], rationale: 'Excelente para cursos online, mentorias e infoprodutos.' },
      { name: 'Trilha Pro', concept: 'Passo a passo estruturado para dominar a área', personality: ['Organizada', 'Moderna', 'Clara'], rationale: 'Comunica método e progressão clara.' },
      { name: 'Mente Aberta Lab', concept: 'Aprendizado contínuo e inovação', personality: ['Criativa', 'Curiosa', 'Contemporânea'], rationale: 'Forte para workshops, treinamentos e comunidades.' },
      { name: 'Ponto de Virada', concept: 'Formação que transforma trajetórias', personality: ['Emocional', 'Forte', 'Memorável'], rationale: 'Alto poder de conversão em lançamentos digitais.' },
    ],
    general: [
      { name: 'Aurelia', concept: 'Excelência atemporal e presença marcante', personality: ['Sofisticada', 'Memorável', 'Sólida'], rationale: 'Nome elegante e versátil que eleva a percepção de valor.' },
      { name: 'Vértice', concept: 'Ponto alto de qualidade e direção', personality: ['Estratégica', 'Moderna', 'Precisa'], rationale: 'Forte em português e excelente para identidade geométrica.' },
      { name: 'Kora', concept: 'Essência e núcleo da proposta de valor', personality: ['Minimalista', 'Forte', 'Global'], rationale: '4 letras fáceis de pronunciar e gravar em qualquer mercado.' },
      { name: 'Lume', concept: 'Clareza, destaque e inovação', personality: ['Luminosa', 'Clean', 'Brasileira'], rationale: 'Curto, poético e muito versátil para marca própria.' },
      { name: 'Norteia', concept: 'Referência segura no seu segmento', personality: ['Confiável', 'Direta', 'Autêntica'], rationale: 'Transmite liderança e propósito claro.' },
      { name: 'Solvra', concept: 'Soluções inteligentes com design autoral', personality: ['Contemporânea', 'Ágil', 'Internacional'], rationale: 'Nome inventado com alta chance de diferenciação.' },
      { name: 'Alva', concept: 'Novo começo com estética limpa', personality: ['Minimalista', 'Elegante', 'Pura'], rationale: '4 letras com ótima legibilidade em logo e domínio.' },
      { name: 'Brisa Co.', concept: 'Experiência leve e bem resolvida', personality: ['Humana', 'Moderna', 'Acessível'], rationale: 'Aproximação natural com o público contemporâneo.' },
      { name: 'Zelo Studio', concept: 'Cuidado extremo em cada entrega', personality: ['Artesanal', 'Premium', 'Confiável'], rationale: 'Valoriza qualidade percebida e atendimento próximo.' },
      { name: 'Orbe', concept: 'Visão completa e presença integrada', personality: ['Sólida', 'Minimalista', 'Global'], rationale: 'Curto, memorável e atemporal.' },
      { name: 'Vero', concept: 'Autenticidade e verdade na entrega', personality: ['Honesta', 'Sofisticada', 'Direta'], rationale: 'Sonoridade limpa que funciona em múltiplos segmentos.' },
      { name: 'Trama', concept: 'Conexão inteligente entre ideias e pessoas', personality: ['Criativa', 'Brasileira', 'Autoral'], rationale: 'Nome forte com personalidade cultural própria.' },
      { name: 'Brio', concept: 'Energia, capricho e personalidade forte', personality: ['Brasileira', 'Autêntica', 'Memorável'], rationale: '4 letras com significado positivo e muita força visual.' },
      { name: 'Lazzo', concept: 'Vínculo duradouro com cada cliente', personality: ['Acolhedora', 'Moderna', 'Elegante'], rationale: 'Sonoridade marcante e ótima registrabilidade.' },
      { name: 'Nexo Brasil', concept: 'Conexão inteligente feita para o mercado local', personality: ['Estratégica', 'Confiável', 'Atual'], rationale: 'Comunica autoridade e abrangência nacional.' },
      { name: 'Faro Criativo', concept: 'Instinto apurado para o que realmente funciona', personality: ['Criativa', 'Ágil', 'Direta'], rationale: 'Expressivo e fácil de associar a resultados.' },
      { name: 'Selo Uno', concept: 'Exclusividade e assinatura única', personality: ['Premium', 'Minimalista', 'Forte'], rationale: 'Transmite curadoria e padrão diferenciado.' },
      { name: 'Vento Sul', concept: 'Renovação, leveza e movimento constante', personality: ['Poética', 'Brasileira', 'Clean'], rationale: 'Visual forte e ótimo potencial de storytelling.' },
    ],
  };

  const bucketText = `${input.brief.segment ?? ''} ${text}`.toLowerCase();
  const bucket = /fitness|roupa|moda|esport|academia|treino/.test(bucketText)
    ? 'fitness'
    : /caf[eé]|restaurante|padaria|gastronom|comida|doceria|burguer|hamburgu|pizza|lanch/.test(bucketText)
      ? 'food'
      : /cl[ií]nic|sa[uú]de|m[eé]dic|odonto|psico|terap|fisiot|hospital/.test(bucketText)
        ? 'health'
        : /pet|veterin|cachorro|gato|banho e tosa|ra[cç][aã]o/.test(bucketText)
          ? 'pet'
          : /barbear|barber|corte masculino|barba/.test(bucketText)
            ? 'barber'
            : /advog|jur[ií]dic|direito|contab|tribut|escrit[oó]rio/.test(bucketText)
              ? 'legal'
              : /im[oó]ve|imobili|arquitet|constru|engenh|reforma|interiores/.test(bucketText)
                ? 'realestate'
                : /curso|escola|mentor|educa|treinament|aula|ensino/.test(bucketText)
                  ? 'education'
                  : /saas|tech|software|app|ia|intelig[eê]ncia|financ|gest[aã]o|sistema/.test(bucketText)
                    ? 'tech'
                    : /skincare|beleza|cosm[eé]t|est[eé]tica|perfum|cabelo|bot[aâ]nic|sal[aã]o/.test(bucketText)
                      ? 'beauty'
                      : 'general';

  const forbidden = (input.brief.forbiddenWords ?? []).map((w) =>
    w
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .trim(),
  ).filter(Boolean);

  const hasForbidden = (candidate: string) => {
    const clean = candidate.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
    return forbidden.some((f) => clean.includes(f));
  };

  const requiredEntries: PoolEntry[] = (input.brief.requiredWords ?? []).slice(0, 4).flatMap((word) => {
    const cap = word.trim().charAt(0).toUpperCase() + word.trim().slice(1);
    if (!cap || hasForbidden(cap)) return [];
    const suffixes = ['Maison', 'Atelier', 'Lab', 'Co.'];
    return suffixes.slice(0, 2).map((suf) => ({
      name: `${cap} ${suf}`,
      concept: `Construído a partir da palavra-chave "${cap}" com acabamento autoral`,
      personality: input.brief.desiredPersonality?.length
        ? input.brief.desiredPersonality.slice(0, 3)
        : ['Autoral', 'Memorável', 'Elegante'],
      rationale: `Incorpora diretamente "${cap}" solicitada no briefing com estrutura pronta para marca.`,
    }));
  });

  const specificSegment = findExactBrandingSegment(input.brief.segment ?? '');
  const cuisineNames: Partial<Record<string, string[]>> = {
    'restaurante-arabe': ['Mesa de Cedro', 'Casa Mezze', 'Pão & Cedro', 'Cedral Cozinha', 'Oliva da Mesa', 'Entre Pitas', 'Brasa do Cedro', 'Mesa de Zaatar', 'Cerâmica & Pita', 'Cedro Dourado', 'Trama do Levante', 'Pátio Mezze'],
    sushi: ['Nori & Mesa', 'Mar de Arroz', 'Casa Nori', 'Linha do Mar', 'Arroz de Lua', 'Mesa Umami', 'Fio do Mar', 'Nori Atelier', 'Onda de Arroz', 'Corte & Mar', 'Pérola do Mar', 'Onda Nori'],
    'restaurante-italiano': ['Massa & Mesa', 'Casa do Trigo', 'Oliva Atelier', 'Mesa de Oliva', 'Farina Mesa', 'Fio de Massa', 'Pátio do Trigo', 'Forno & Taça', 'Trigo Dourado', 'Mesa Mediterrânea', 'Terra de Oliva', 'Casa da Massa'],
    'restaurante-brasileiro': ['Mesa de Origem', 'Casa do Quintal', 'Grão da Terra', 'Brasa de Terra', 'Pátio Brasil', 'Raiz & Mesa', 'Tempero do Quintal', 'Cozinha da Serra', 'Verde Quintal', 'Mesa de Casa', 'Terra na Mesa', 'Canto do Sabor'],
    'restaurante-mexicano': ['Mesa de Milho', 'Casa Tortilla', 'Brasa de Milho', 'Milho & Brasa', 'Pátio Taco', 'Mesa de Agave', 'Tortilla Atelier', 'Fogo de Milho', 'Casa de Barro', 'Canto da Tortilla', 'Sol de Milho', 'Pátio Agave'],
    'restaurante-vegetal': ['Mesa Folha', 'Raiz Clara', 'Casa Brotto', 'Horta & Mesa', 'Verde de Casa', 'Grão Folha', 'Raiz de Sol', 'Pátio Verde', 'Talo & Terra', 'Mesa de Horta', 'Folha Dourada', 'Terra Viva'],
    'restaurante-indiano': ['Mesa de Especiarias', 'Pátio Aromas', 'Casa Masala', 'Brasa de Especiarias', 'Grão de Aroma', 'Mesa de Cúrcuma', 'Cúrcuma & Mesa', 'Pátio de Arroz', 'Casa de Aromas', 'Trama Masala', 'Aroma de Terra', 'Mesa de Cardamomo'],
    'restaurante-tailandes': ['Mesa de Lima', 'Casa Thai', 'Ervas & Mesa', 'Pátio de Lima', 'Mesa de Coco', 'Flor de Lima', 'Trama de Ervas', 'Casa de Ervas', 'Pátio de Noodles', 'Aroma de Lima', 'Mesa de Capim', 'Cozinha de Lima'],
  };
  const nicheNames = specificSegment ? cuisineNames[specificSegment] : undefined;
  const nicheEntries: PoolEntry[] = (nicheNames ?? []).map(name => ({
    name, concept: `Uma identidade gastronômica autoral para ${input.brief.specialty || input.brief.segment}`,
    personality: ['Autêntica', 'Acolhedora', 'Contemporânea'],
    rationale: 'Candidato criativo associado à direção gastronômica informada; exige verificação de marca e domínio.',
  }));
  // Never fill a confirmed specialty with unrelated fallback names such as cafeteria or fitness.
  const neutralNicheEntries = input.brief.specialty ? pools.general.map(entry => ({
    ...entry, concept: `Identidade autoral para ${input.brief.specialty}`,
    rationale: 'Nome conceitual neutro para a especialidade informada; exige verificação de marca e domínio.',
  })) : [];
  const combined = input.brief.specialty || nicheEntries.length
    ? [...requiredEntries, ...nicheEntries, ...neutralNicheEntries, ...pools.general, ...neutralNicheEntries.map(entry => ({ ...entry, name: entry.name.includes(' ') ? entry.name.replace(/\s+/g, '') : `Casa ${entry.name}` }))]
    : [...requiredEntries, ...pools[bucket], ...pools.general, ...pools.food, ...pools.fitness, ...pools.tech];
  const filtered = combined.filter((item) => {
    const low = item.name.toLowerCase();
    if (excluded.has(low)) return false;
    if (hasForbidden(item.name)) return false;
    if (input.mode === 'shorter' && item.name.replace(/\s+/g, '').length > 7) return false;
    return true;
  });

  const picked: PoolEntry[] = [];
  const seen = new Set<string>();
  for (const item of [...filtered, ...combined]) {
    const key = item.name.toLowerCase();
    if (seen.has(key) || excluded.has(key) || hasForbidden(item.name)) continue;
    seen.add(key);
    picked.push(item);
    if (picked.length >= input.count) break;
  }

  return {
    names: picked.map((p, idx) => {
      const slug = p.name
        .normalize('NFD')
        .replace(/[\u0300-\u036f]/g, '')
        .toLowerCase()
        .replace(/[^a-z0-9]/g, '');
      const differentiation = 82 + ((idx * 3) % 14);
      return {
        name: p.name,
        meaning: p.concept,
        rationale: p.rationale,
        pronunciation: p.name,
        pronunciationEase: p.name.replace(/\s+/g, '').length <= 8 ? 'alta' : 'media',
        genericRisk: differentiation >= 85 ? 'baixo' : 'medio',
        spellingVariations: p.name.includes(' ')
          ? [p.name.replace(/\s+/g, ''), p.name.toUpperCase()]
          : [p.name.toUpperCase(), `${p.name} Studio`],
        sloganSuggestions: [
          `${p.name} — ${p.concept}.`,
          `${p.name}: assinatura própria em cada detalhe.`,
        ],
        concept: p.concept,
        personality: p.personality,
        scores: {
          differentiation,
          memorability: 84 + ((idx * 5) % 13),
          segmentFit: 86 + ((idx * 2) % 12),
        },
        linguisticRisks: [],
        domainSuggestions: slug ? [`${slug}.com.br`, `${slug}.com`] : [],
      };
    }),
  };
}

export const aiBrandNameGenerator: BrandNameGenerator = {
  async positioning(brief) {
    const result = await complete(
      SYSTEM,
      `${briefText(brief)}\n\nDefina o posicionamento em 1 ou 2 frases (máx. 300 caracteres) e responda {"positioning": "..."}.`,
    );
    if (result) {
      const parsed = parseJson(result.text) as { positioning?: unknown } | null;
      const p = typeof parsed?.positioning === 'string' ? parsed.positioning.trim() : '';
      if (p) return { text: p.slice(0, 300), model: result.model };
    }
    const basePos = brief.positioning?.trim();
    const fallbackText =
      basePos ||
      `Marca contemporânea e memorável focada em ${brief.segment ? `${brief.segment} — ` : ''}${brief.brief.slice(0, 140)}, combinando identidade forte, clareza de proposta e presença digital pronta para escalar.`;
    return { text: fallbackText.slice(0, 300), model: 'clauthor-local-engine' };
  },
  async names({ brief, positioning, mode, focus, exclude, count }) {
    const result = await complete(
      SYSTEM,
      `${briefText(brief)}\nPosicionamento: ${positioning}\n\n${MODE_HINT[mode]}${focus ? ` Posicionamento pedido: ${focus}.` : ''}
${exclude.length ? `Não repita: ${exclude.slice(0, 60).join(', ')}.` : ''}
Gere exatamente ${count} nomes CRIATIVOS, MEMORÁVEIS e QUE FAÇAM REAL SENTIDO para o segmento informado — distribua entre:
1) Nomes curtos e autorais (4 a 7 letras, fáceis de falar no idioma pedido);
2) Nomes compostos modernos que comunicam o nicho com elegância;
3) Nomes conceituais/metafóricos com história forte;
4) Nomes premium e diferenciados.
NUNCA afirme que domínio, razão social ou marca estão disponíveis (trate tudo apenas como sugestão criativa).
Evite clichês genéricos saturados e respeite estritamente palavras proibidas.
Responda {"names":[{"name","meaning","rationale","pronunciation","pronunciationEase":"alta|media|complexa","genericRisk":"baixo|medio|alto","spellingVariations":["..."],"sloganSuggestions":["..."],"concept","personality":[],"scores":{"differentiation":0-100,"memorability":0-100,"segmentFit":0-100},"linguisticRisks":[],"domainSuggestions":["nome.com.br"]}]}.
Seja conciso: meaning e concept até 80 caracteres cada, rationale até 140 caracteres, somente uma variação, um slogan curto, até três traços de personalidade e dois domínios sugeridos por nome. Não repita a mesma justificativa em vários campos. Os scores são estimativas qualitativas suas, seja crítico. Em linguisticRisks liste riscos reais ou [] se não vê nenhum.`,
    );
    if (result) {
      const parsed = parseJson(result.text);
      if (parsed && typeof parsed === 'object') {
        return { raw: parsed, model: result.model };
      }
    }
    return {
      raw: buildFallbackNames({ brief, mode, focus, exclude, count }),
      model: 'clauthor-local-engine',
    };
  },
};
